import { useCallback, useEffect, useState } from 'react';
import { getClinic } from '../services/clinic/clinic.service.js';

// The clinic's name, address and phone come from the server (CLINIC_* in the backend .env).
// They are fetched once per session and kept in memory; a failed request is never cached.
let cached = null;
let pending = null;

export function clearClinicCache() {
  cached = null;
  pending = null;
}

function fetchClinic() {
  if (!pending) {
    pending = getClinic()
      .then((clinic) => {
        cached = clinic;
        return clinic;
      })
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}

export function useClinic() {
  const [clinic, setClinic] = useState(cached);
  const [loading, setLoading] = useState(cached === null);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (cached) {
      setClinic(cached);
      setLoading(false);
      return undefined;
    }
    let ignore = false;
    setLoading(true);
    setError(null);
    fetchClinic()
      .then((value) => {
        if (!ignore) setClinic(value);
      })
      .catch((err) => {
        if (!ignore) setError(err.message || 'Could not load clinic details.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { clinic, loading, error, retry };
}
