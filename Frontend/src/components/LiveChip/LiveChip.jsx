export default function LiveChip({ connected = true }) {
  const cls = connected ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700';
  const dot = connected ? 'bg-emerald-500' : 'bg-red-500';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${cls}`}
      title="Real-time connection"
    >
      <i className={`h-2 w-2 rounded-full ${dot}`} />
      {connected ? 'Live' : 'Offline'}
    </span>
  );
}
