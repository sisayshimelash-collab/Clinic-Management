import { useCallback, useEffect, useRef, useState } from 'react';
import { getPatient, getPatientVisits } from '../services/patients/patients.service.js';
import { getMedicalInfo } from '../services/medical/medical.service.js';

const FETCH = { patient: getPatient, medical: getMedicalInfo, history: getPatientVisits };
const KEYS = Object.keys(FETCH);
const blank = () => ({ data: null, loading: true, error: null });
const initial = () => ({ patient: blank(), medical: blank(), history: blank() });

// Loads the three parts of a profile in parallel. Each part has its own data, loading and error, so a
// failed history never hides the allergies. Only the newest request of a part may write, and answers
// that arrive after the id changed or the page closed are ignored. Nothing is stored outside React state.
export function usePatientProfile(id) {
  const [state, setState] = useState(initial);
  const latest = useRef({ patient: 0, medical: 0, history: 0 });

  const load = useCallback(
    async (key, { quiet = false } = {}) => {
      const n = ++latest.current[key];
      if (!quiet) setState((s) => ({ ...s, [key]: { data: null, loading: true, error: null } }));
      try {
        const data = await FETCH[key](id);
        if (n !== latest.current[key]) return;
        setState((s) => ({ ...s, [key]: { data, loading: false, error: null } }));
      } catch (err) {
        if (n !== latest.current[key]) return;
        setState((s) => ({
          ...s,
          [key]: { data: quiet ? s[key].data : null, loading: false, error: { message: err.message || 'Something went wrong.', status: err.status } },
        }));
      }
    },
    [id],
  );

  useEffect(() => {
    const counters = latest.current;
    setState(initial());
    if (id == null) return undefined; // not a valid id: nothing to request
    KEYS.forEach((key) => load(key));
    return () => {
      KEYS.forEach((key) => {
        counters[key] += 1; // anything still in flight is now stale
      });
    };
  }, [id, load]);

  const reloadMedical = useCallback(() => load('medical'), [load]);
  const reloadHistory = useCallback((options) => load('history', options), [load]);
  const reloadPatient = useCallback(() => load('patient'), [load]);
  const setMedical = useCallback((data) => {
    latest.current.medical += 1;
    setState((s) => ({ ...s, medical: { data, loading: false, error: null } }));
  }, []);

  return { ...state, reloadPatient, reloadMedical, reloadHistory, setMedical };
}
