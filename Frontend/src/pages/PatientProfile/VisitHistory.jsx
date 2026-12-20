import CardHeader from '../../components/CardHeader/CardHeader.jsx';
import ErrorState from '../../components/ErrorState/ErrorState.jsx';
import Skeleton from '../../components/Skeleton/Skeleton.jsx';
import { clinicToday, formatVisitDate } from '../../lib/clinic-date.js';

const CHIP = 'rounded bg-slate-100 px-1.5 py-0.5';

function RecordChips({ records }) {
  const chips = [];
  if (records?.has_notes) chips.push('Notes');
  if (records?.medicine_count > 0) chips.push(`Rx (${records.medicine_count})`);
  if (records?.lab_result_count > 0) chips.push(`Labs (${records.lab_result_count})`);
  if (records?.attachment_count > 0) chips.push(`Files (${records.attachment_count})`);
  if (chips.length === 0) return null;
  return (
    <span className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] font-semibold">
      {chips.map((c) => <span key={c} className={CHIP}>{c}</span>)}
    </span>
  );
}

// Every past visit, newest first, as returned. An entry is a button; the selected one has aria-current.
export default function VisitHistory({ section, selectedId, onSelect, onRetry }) {
  const { data, loading, error } = section;
  const today = clinicToday();

  let body;
  if (loading) {
    body = <div className="p-5"><Skeleton rows={3} /></div>;
  } else if (error) {
    body = <ErrorState title="Could not load the visit history" description={error.message} onRetry={onRetry} />;
  } else if (data.length === 0) {
    body = <p className="p-5 text-sm text-slate-500">No earlier visits</p>;
  } else {
    body = (
      <ol className="p-5 text-sm">
        {data.map((v, i) => {
          const selected = v.id === selectedId;
          const live = v.visit_date === today && v.status === 'in_consultation';
          return (
            <li key={v.id} className={`relative ml-2 border-l-2 pl-7 ${i === data.length - 1 ? 'border-transparent' : 'border-slate-200'}`}>
              <span
                aria-hidden="true"
                className={`absolute -left-[9px] top-3 h-4 w-4 rounded-full ${selected || live ? 'bg-brand-600 ring-4 ring-brand-100' : 'border-2 border-slate-300 bg-white'}`}
              />
              <button
                type="button"
                onClick={() => onSelect(v.id)}
                aria-current={selected ? 'true' : undefined}
                className={`mb-2 w-full rounded-xl px-3 py-2 text-left hover:bg-slate-50 ${selected ? 'bg-brand-50' : ''} ${live ? 'ring-1 ring-brand-200' : ''}`}
              >
                <span className="block font-semibold">
                  {formatVisitDate(v.visit_date)}
                  {v.visit_date === today ? <span className="text-xs font-medium text-brand-700"> · today</span> : null}
                </span>
                <span className="block text-slate-500">{v.reason}</span>
                <RecordChips records={v.records} />
              </button>
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white shadow-card">
      <CardHeader title="Visit history" meta="Newest first" />
      {body}
    </div>
  );
}
