import { useCallback, useState } from 'react';

const KEY = 'clinic.muted';

function read() {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

// The reception sound choice is remembered on this computer.
export function useMute() {
  const [muted, setMuted] = useState(read);
  const toggle = useCallback(() => {
    setMuted((current) => {
      const next = !current;
      try {
        localStorage.setItem(KEY, next ? '1' : '0');
      } catch {
        /* the choice just is not remembered */
      }
      return next;
    });
  }, []);
  return { muted, toggle };
}
