import Icon from '../Icon/Icon.jsx';
import { TONE_CLASSES } from '../../lib/tone.js';

export default function StatTile({ icon, tone = 'violet', label, value, hint }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card transition hover:shadow-md">
      <div className={`grid h-14 w-14 place-items-center rounded-2xl shadow-md ${TONE_CLASSES[tone]}`}>
        <Icon name={icon} />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        <p className="text-3xl font-extrabold leading-tight text-slate-900">{value}</p>
        <p className="truncate text-xs text-slate-500">{hint || ''}</p>
      </div>
    </div>
  );
}
