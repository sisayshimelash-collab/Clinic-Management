import CardHeader from '../../components/CardHeader/CardHeader.jsx';
import Skeleton from '../../components/Skeleton/Skeleton.jsx';

export default function WaitingList({ visits, loading }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white shadow-card">
      <CardHeader title="Waiting" meta={loading ? '' : `${visits.length} ${visits.length === 1 ? 'patient' : 'patients'}`} />
      {loading ? (
        <div className="p-5">
          <Skeleton rows={3} />
        </div>
      ) : visits.length === 0 ? (
        <p className="px-5 py-6 text-center text-sm text-slate-500">No patients are waiting.</p>
      ) : (
        <ul className="divide-y divide-slate-100 text-sm">
          {visits.map((v, i) => (
            <li key={v.id} className="flex items-center gap-3 px-5 py-3.5">
              <span className={`grid h-10 w-10 place-items-center rounded-xl font-extrabold ${i === 0 ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-600'}`}>{v.queue_number}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{v.patient.full_name}</p>
                <p className="truncate text-slate-500">{v.reason}</p>
              </div>
              {i === 0 ? <span className="rounded-full bg-brand-100 px-2.5 py-0.5 text-[11px] font-semibold text-brand-700">Next</span> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
