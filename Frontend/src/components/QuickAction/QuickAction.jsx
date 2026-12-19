import { Link } from 'react-router-dom';
import Icon from '../Icon/Icon.jsx';
import { TONE_CLASSES } from '../../lib/tone.js';

const BASE = 'group flex w-full items-start gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 text-left shadow-card transition';
const ACTIVE = 'hover:-translate-y-0.5 hover:border-brand-500 hover:shadow-lift';

export default function QuickAction({ icon, tone = 'violet', title, description, onClick, href, disabled = false }) {
  const body = (
    <>
      <div className={`grid h-12 w-12 place-items-center rounded-xl shadow-md ${TONE_CLASSES[tone]}`}>
        <Icon name={icon} />
      </div>
      <div className="flex-1">
        <p className="font-bold text-slate-900">{title}</p>
        <p className="mt-0.5 text-sm text-slate-500">{description}</p>
      </div>
      {disabled ? null : <span className="text-slate-300 transition group-hover:text-brand-600">→</span>}
    </>
  );

  if (disabled) {
    return (
      <div aria-disabled="true" className={`${BASE} cursor-not-allowed opacity-55`}>
        {body}
      </div>
    );
  }
  if (href) {
    return (
      <Link to={href} className={`${BASE} ${ACTIVE}`}>
        {body}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={`${BASE} ${ACTIVE}`}>
      {body}
    </button>
  );
}
