import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import EmptyState from '../../components/EmptyState/EmptyState.jsx';
import ErrorState from '../../components/ErrorState/ErrorState.jsx';
import { clinicToday, formatVisitDate } from '../../lib/clinic-date.js';
import { useAutosave } from '../../hooks/useAutosave.js';
import { getVisitNotes, saveVisitNotes } from '../../services/medical/medical.service.js';
import SaveIndicator from './SaveIndicator.jsx';

const MAX = 5000;
const SHOW_COUNTER_FROM = 4500;
const FIELDS = [
  ['symptoms', 'Symptoms', ''],
  ['findings', 'Findings', ''],
  ['advice', 'Advice', 'Advice to the patient…'],
];

function NoteBox({ name, label, placeholder, value, readOnly, onChange, onBlur }) {
  const id = useId();
  const ref = useRef(null);
  // The box grows with its text (at least 3 rows).
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label htmlFor={id} className="block text-sm font-medium">{label}</label>
        {value.length >= SHOW_COUNTER_FROM ? (
          <span className={`text-xs ${value.length >= MAX ? 'font-semibold text-red-600' : 'text-slate-500'}`}>{value.length}/{MAX}</span>
        ) : null}
      </div>
      <textarea
        ref={ref}
        id={id}
        name={name}
        rows={3}
        maxLength={MAX}
        value={value}
        readOnly={readOnly}
        placeholder={readOnly ? undefined : placeholder}
        onChange={(e) => onChange(name, e.target.value)}
        onBlur={onBlur}
        className={`w-full resize-none rounded-xl border border-slate-300 px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-brand-500 ${readOnly ? 'bg-slate-50 text-slate-700' : 'bg-white'}`}
      />
    </div>
  );
}

// The three texts of one visit. Mounted only after the notes have loaded, and once per visit (keyed by
// the page), so the saved baseline is always the server's.
function NotesEditor({ visit, notes, editable, connected, flushRef, heading }) {
  const [text, setText] = useState({ symptoms: notes.symptoms, findings: notes.findings, advice: notes.advice });
  const save = useCallback((value) => saveVisitNotes(visit.id, value), [visit.id]);
  const auto = useAutosave({
    value: text,
    initialValue: text,
    initialSavedAt: notes.updated_at,
    save,
    enabled: editable,
    connected,
  });

  useEffect(() => {
    flushRef.current = auto.flush;
    return () => {
      flushRef.current = null;
    };
  }, [auto.flush, flushRef]);

  const change = (name, value) => setText((t) => ({ ...t, [name]: value }));

  return (
    <div className="space-y-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">{heading}</span>
        {editable ? <SaveIndicator status={auto.status} savedAt={auto.savedAt} error={auto.error} onRetry={auto.retry} /> : <span className="text-sm text-slate-500">Read only</span>}
      </div>
      {FIELDS.map(([name, label, placeholder]) => (
        <NoteBox key={name} name={name} label={label} placeholder={placeholder} value={text[name]} readOnly={!editable} onChange={change} onBlur={auto.flush} />
      ))}
      <p className="text-xs text-slate-500">Notes are optional. A visit can be completed with none.</p>
    </div>
  );
}

// Loads one visit's notes and decides whether they can be written, only read, or not yet.
export default function NotesTab({ visit, connected, onStart, busy, flushRef }) {
  const [state, setState] = useState({ visitId: null, loading: true, error: null, notes: null });
  const latest = useRef(0);
  const visitId = visit?.id;

  const load = useCallback(async () => {
    const n = ++latest.current;
    setState({ visitId, loading: true, error: null, notes: null });
    try {
      const notes = await getVisitNotes(visitId);
      if (n === latest.current) setState({ visitId, loading: false, error: null, notes });
    } catch (err) {
      if (n === latest.current) setState({ visitId, loading: false, error: err.message || 'Could not load the notes.', notes: null });
    }
  }, [visitId]);

  useEffect(() => {
    if (visitId == null) return undefined;
    load();
    return () => {
      latest.current += 1; // answers for a visit that is no longer selected are ignored
    };
  }, [visitId, load]);

  if (!visit) return <EmptyState title="No visit selected" description="Select a visit from the history to see its notes." />;

  const isToday = visit.visit_date === clinicToday();
  const started = visit.status === 'in_consultation' || visit.status === 'completed';

  if (isToday && visit.status === 'called') {
    return (
      <div className="p-6">
        <EmptyState title="Start the consultation to write notes" description="Notes can be written once the consultation has started." />
        {onStart ? (
          <p className="text-center">
            <button
              type="button"
              onClick={onStart}
              disabled={busy || !connected}
              className="min-h-[44px] rounded-xl bg-brand-600 px-6 py-3 font-semibold text-white shadow-lift hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Start consultation
            </button>
          </p>
        ) : null}
      </div>
    );
  }
  if (!started) {
    return <EmptyState title="No notes for this visit" description="Notes can be written once the consultation has started." />;
  }
  // Until the answer for this very visit is here, show the loading state (never another visit's notes).
  if (state.loading || state.visitId !== visitId) {
    return (
      <div className="animate-pulse space-y-5 p-6" role="status" aria-label="Loading">
        {FIELDS.map(([name]) => (
          <div key={name} className="space-y-2">
            <div className="h-3 w-24 rounded bg-slate-200" />
            <div className="h-20 rounded-xl bg-slate-100" />
          </div>
        ))}
      </div>
    );
  }
  if (state.error) {
    // No boxes: a blank box must never be able to overwrite notes that exist.
    return <ErrorState title="Could not load the notes" description={state.error} onRetry={load} />;
  }
  const editable = isToday;
  return (
    <NotesEditor
      key={visit.id}
      visit={visit}
      notes={state.notes}
      editable={editable}
      connected={connected}
      flushRef={flushRef}
      heading={`Visit notes · ${isToday ? 'today' : formatVisitDate(visit.visit_date)}`}
    />
  );
}
