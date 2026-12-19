import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../Icon/Icon.jsx';

const ToastContext = createContext(null);
const DURATION = 3500;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());
  const nextId = useRef(1);

  const show = useCallback((message, type = 'success') => {
    const id = nextId.current++;
    setToasts((list) => [...list, { id, message, type }]);
    const timer = setTimeout(() => {
      timers.current.delete(id);
      setToasts((list) => list.filter((t) => t.id !== id));
    }, DURATION);
    timers.current.set(id, timer);
  }, []);

  useEffect(() => {
    const active = timers.current;
    return () => {
      active.forEach((t) => clearTimeout(t));
      active.clear();
    };
  }, []);

  const value = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="no-print fixed bottom-5 right-5 z-[90] space-y-2">
        {toasts.map((t) => {
          const error = t.type === 'error';
          return (
            <div
              key={t.id}
              role="status"
              className={`flex animate-pop items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-2xl ${error ? 'bg-red-600' : 'bg-slate-900'}`}
            >
              <span className={`grid h-6 w-6 place-items-center rounded-full ${error ? 'bg-white/20' : 'bg-emerald-500'}`}>
                <Icon name={error ? 'alert' : 'check'} className="h-4 w-4" />
              </span>
              {t.message}
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
