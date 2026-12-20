import CardHeader from '../../components/CardHeader/CardHeader.jsx';

// A skipped patient can be recalled only when nobody is in the room.
export default function SkippedList({ visits, canRecall, busy, onRecall }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white shadow-card">
      <CardHeader title="Skipped" meta="Can be recalled" />
      {visits.length === 0 ? (
        <p className="px-5 py-6 text-center text-sm text-slate-500">Nobody has been skipped.</p>
      ) : (
        <ul className="divide-y divide-slate-100 text-sm">
          {visits.map((v) => (
            <li key={v.id} className="flex items-center gap-3 px-5 py-3.5">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-50 font-extrabold text-amber-700">{v.queue_number}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{v.patient.full_name}</p>
                <p className="truncate text-slate-500">{v.reason}</p>
              </div>
              <button
                type="button"
                onClick={() => onRecall(v)}
                disabled={!canRecall || busy}
                title={canRecall ? undefined : 'Finish or skip the current patient first'}
                className="min-h-[44px] rounded-lg border border-slate-300 px-3 text-xs font-semibold hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Recall
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
