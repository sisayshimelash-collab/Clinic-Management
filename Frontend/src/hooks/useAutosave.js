import { useCallback, useEffect, useRef, useState } from 'react';

const sameValue = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k]);

// Saves `value` (an object of texts) a little after the user stops changing it.
//
// status: idle (nothing saved yet) | dirty | saving | saved | failed | offline
// - One request at a time. Text that changes during a save is sent by a new request as soon as the
//   current one ends, so the server's last write always equals what is on screen.
// - flush() saves now and resolves true when everything on screen is saved. Blur, leaving and the
//   page's buttons use it.
// - A failure keeps the text. It retries by itself after retryDelay, up to maxRetries times, then waits
//   for retry(). A client error (4xx, for example 409) is not retried: it will not fix itself.
// - Nothing is stored outside React state.
export function useAutosave({
  value,
  save,
  initialValue,
  initialSavedAt = null,
  delay = 1500,
  retryDelay = 5000,
  maxRetries = 3,
  enabled = true,
  connected = true,
}) {
  const [info, setInfo] = useState({ status: initialSavedAt ? 'saved' : 'idle', savedAt: initialSavedAt, error: null });

  const latest = useRef(value);
  latest.current = value;
  const saveRef = useRef(save);
  saveRef.current = save;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const connectedRef = useRef(connected);
  connectedRef.current = connected;

  const savedValue = useRef(initialValue ?? value);
  const loop = useRef(null); // the running save loop, if any
  const debounce = useRef(null);
  const retryTimer = useRef(null);
  const retries = useRef(0);
  const halted = useRef(false); // a client error: stop retrying
  const mounted = useRef(true);

  const put = useCallback((patch) => {
    if (mounted.current) setInfo((s) => ({ ...s, ...patch }));
  }, []);
  const isDirty = () => !sameValue(latest.current, savedValue.current);

  const flush = useCallback(() => {
    clearTimeout(debounce.current);
    clearTimeout(retryTimer.current);
    if (!enabledRef.current) return Promise.resolve(true);
    if (loop.current) return loop.current; // the running loop sends the newest text when it ends
    if (!isDirty()) return Promise.resolve(true);
    if (!connectedRef.current) {
      put({ status: 'offline', error: null });
      return Promise.resolve(false);
    }
    loop.current = (async () => {
      let ok = true;
      while (isDirty()) {
        const sent = latest.current;
        put({ status: 'saving', error: null });
        try {
          const saved = await saveRef.current(sent);
          savedValue.current = sent;
          retries.current = 0;
          halted.current = false;
          put({ savedAt: saved?.updated_at ?? new Date().toISOString(), status: isDirty() ? 'saving' : 'saved' });
        } catch (err) {
          ok = false;
          const status = err?.status;
          halted.current = status >= 400 && status < 500;
          put({ status: 'failed', error: { message: err?.message || 'Could not save.', status } });
          if (!halted.current && retries.current < maxRetries) {
            retries.current += 1;
            retryTimer.current = setTimeout(() => flush(), retryDelay);
          }
          break;
        }
      }
      loop.current = null;
      return ok && !isDirty();
    })();
    return loop.current;
  }, [maxRetries, put, retryDelay]);

  // A change starts (or restarts) the quiet-period timer.
  useEffect(() => {
    if (!enabled) return undefined;
    clearTimeout(debounce.current);
    if (!isDirty()) {
      setInfo((s) => (s.status === 'dirty' || s.status === 'offline' ? { ...s, status: s.savedAt ? 'saved' : 'idle' } : s));
      return undefined;
    }
    if (!connected) {
      setInfo((s) => ({ ...s, status: 'offline', error: null }));
      return undefined;
    }
    setInfo((s) => (s.status === 'saving' ? s : { ...s, status: 'dirty', error: null }));
    debounce.current = setTimeout(() => flush(), delay);
    return () => clearTimeout(debounce.current);
  }, [value, enabled, connected, delay, flush]);

  // When the connection returns, whatever is waiting is saved at once.
  useEffect(() => {
    if (connected && enabled && isDirty()) {
      retries.current = 0;
      halted.current = false;
      flush();
    }
  }, [connected, enabled, flush]);

  // Hiding the page (switching browser tab) saves now.
  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && flush();
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [flush]);

  // Closing the page with text that is not safely saved asks the browser to confirm.
  const unsafe = enabled && info.status !== 'saved' && info.status !== 'idle';
  useEffect(() => {
    if (!unsafe) return undefined;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [unsafe]);

  // Leaving the editor sends what is left. Answers that arrive later are ignored by the page.
  useEffect(() => {
    mounted.current = true; // set again because development StrictMode runs the cleanup once early
    return () => {
      mounted.current = false;
      clearTimeout(debounce.current);
      clearTimeout(retryTimer.current);
      flush();
    };
  }, [flush]);

  const retry = useCallback(() => {
    retries.current = 0;
    halted.current = false;
    return flush();
  }, [flush]);

  return { ...info, flush, retry };
}
