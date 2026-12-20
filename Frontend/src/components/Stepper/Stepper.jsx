import Icon from '../Icon/Icon.jsx';
import StatusPill from '../StatusPill/StatusPill.jsx';

const STEPS = ['Waiting', 'Called', 'In consultation', 'Completed'];
const INDEX = { waiting: 0, called: 1, in_consultation: 2, completed: 3 };

export default function Stepper({ status }) {
  const off = status === 'skipped' || status === 'cancelled';
  const shown = off ? STEPS.slice(0, 2) : STEPS;
  const current = off ? -1 : INDEX[status] ?? 0;

  return (
    <div className="flex flex-wrap items-center gap-3">
      <ol className="flex flex-1 items-center" aria-label="Visit progress">
        {shown.map((label, i) => {
          const done = !off && i < current;
          const now = !off && i === current;
          const last = i === shown.length - 1;
          const circle = done
            ? 'bg-brand-600 text-white'
            : now
              ? 'bg-white text-brand-700 ring-2 ring-brand-600'
              : 'bg-slate-100 text-slate-400';
          const text = now ? 'font-bold text-slate-900' : done ? 'font-medium text-slate-700' : 'text-slate-400';
          return (
            <li key={label} className={`flex items-center ${last ? '' : 'flex-1'}`} aria-current={now ? 'step' : undefined}>
              <span className="flex items-center gap-2">
                <span className={`grid h-8 w-8 place-items-center rounded-full text-xs font-bold ${circle}`}>
                  {done ? <Icon name="check" className="h-4 w-4" /> : i + 1}
                </span>
                <span className={`text-sm ${now ? "inline" : "hidden lg:inline"} ${text}`}>{label}</span>
              </span>
              {last ? null : (
                <span className={`mx-3 h-0.5 flex-1 rounded ${done ? 'bg-brand-600' : 'bg-slate-200'}`} />
              )}
            </li>
          );
        })}
      </ol>
      {off ? <StatusPill status={status} /> : null}
    </div>
  );
}
