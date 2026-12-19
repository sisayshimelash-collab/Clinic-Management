const ROWS = [
  ['w-1/2', 'w-1/3'],
  ['w-2/5', 'w-1/4'],
  ['w-3/5', 'w-1/3'],
];

export default function Skeleton({ rows = 3 }) {
  return (
    <div className="animate-pulse space-y-3" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => {
        const [a, b] = ROWS[i % ROWS.length];
        return (
          <div key={i} className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-full bg-slate-200" />
            <div className="flex-1 space-y-2">
              <div className={`h-3 rounded bg-slate-200 ${a}`} />
              <div className={`h-3 rounded bg-slate-100 ${b}`} />
            </div>
            <div className="h-6 w-16 rounded-full bg-slate-200" />
          </div>
        );
      })}
    </div>
  );
}
