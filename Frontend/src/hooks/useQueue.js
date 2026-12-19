import { useCallback, useEffect, useRef, useState } from 'react';
import { getSocket } from '../services/core/socket.client.js';
import { getToday } from '../services/visits/visits.service.js';

const EVENTS = ['visit:created', 'visit:called', 'visit:notified', 'visit:updated'];
const MIDNIGHT_CHECK_MS = 60_000;

const byQueueNumber = (a, b) => a.queue_number - b.queue_number;

function clinicToday() {
  const timeZone = import.meta.env.VITE_APP_TIMEZONE || 'Africa/Addis_Ababa';
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

// Today's queue, kept live from the server's Socket.IO events. State changes only from server data
// (responses and events), never optimistically, so nothing looks done before the server confirms it.
export function useQueue({ onCalled } = {}) {
  const [visits, setVisits] = useState([]);
  const [date, setDate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [connected, setConnected] = useState(() => getSocket().connected);

  const onCalledRef = useRef(onCalled);
  onCalledRef.current = onCalled;
  const dateRef = useRef(null);
  const latestLoad = useRef(0);
  const mounted = useRef(true);

  // Replaces the whole list with the server's. Only the newest request may write, so a slow older
  // answer can never overwrite a newer one.
  const load = useCallback(async ({ showLoading = false } = {}) => {
    const id = ++latestLoad.current;
    if (showLoading) setLoading(true);
    try {
      const data = await getToday();
      if (!mounted.current || id !== latestLoad.current) return;
      dateRef.current = data.date;
      setDate(data.date);
      setVisits([...data.visits].sort(byQueueNumber));
      setError(null);
    } catch (err) {
      if (!mounted.current || id !== latestLoad.current) return;
      setError(err.message || 'Could not load the queue.');
    } finally {
      if (mounted.current && id === latestLoad.current) setLoading(false);
    }
  }, []);

  const upsert = useCallback((visit) => {
    setVisits((current) => {
      const exists = current.some((v) => v.id === visit.id);
      const next = exists ? current.map((v) => (v.id === visit.id ? visit : v)) : [...current, visit];
      return next.sort(byQueueNumber);
    });
  }, []);

  useEffect(() => {
    mounted.current = true;
    const socket = getSocket();
    let seenConnect = socket.connected;
    setConnected(socket.connected);

    load({ showLoading: true });

    const handlers = EVENTS.map((name) => {
      const handler = ({ visit }) => {
        // A visit from another day means midnight has passed: rebuild instead of mixing two days.
        if (dateRef.current && visit.visit_date !== dateRef.current) {
          load();
          return;
        }
        upsert(visit);
        if (name === 'visit:called') onCalledRef.current?.(visit);
      };
      socket.on(name, handler);
      return [name, handler];
    });

    const onConnect = () => {
      setConnected(true);
      // After a reconnect, events may have been missed: take the server's full list again.
      if (seenConnect) load();
      seenConnect = true;
    };
    const onDown = () => setConnected(false);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDown);
    socket.on('connect_error', onDown);

    const timer = setInterval(() => {
      if (dateRef.current && clinicToday() !== dateRef.current) load();
    }, MIDNIGHT_CHECK_MS);

    return () => {
      mounted.current = false;
      latestLoad.current += 1;
      handlers.forEach(([name, handler]) => socket.off(name, handler));
      socket.off('connect', onConnect);
      socket.off('disconnect', onDown);
      socket.off('connect_error', onDown);
      clearInterval(timer);
    };
  }, [load, upsert]);

  const reload = useCallback(() => load({ showLoading: true }), [load]);

  return { visits, date, loading, error, connected, reload, upsert };
}
