export const STATUS = {
  waiting: { label: 'Waiting', cls: 'bg-sky-50 text-sky-700' },
  called: { label: 'Called', cls: 'bg-amber-100 text-amber-800' },
  in_consultation: { label: 'In consultation', cls: 'bg-violet-100 text-violet-700' },
  completed: { label: 'Completed', cls: 'bg-emerald-50 text-emerald-700' },
  skipped: { label: 'Skipped', cls: 'bg-slate-100 text-slate-600' },
  cancelled: { label: 'Cancelled', cls: 'bg-red-50 text-red-700' },
};

export default function StatusPill({ status }) {
  const s = STATUS[status] || { label: String(status || 'Unknown'), cls: 'bg-slate-100 text-slate-600' };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${s.cls}`}>
      {s.label}
    </span>
  );
}
