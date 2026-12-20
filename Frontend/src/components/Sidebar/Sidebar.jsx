import { Link, useNavigate } from 'react-router-dom';
import Icon from '../Icon/Icon.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { initials } from '../../lib/patient.js';
import { NAV, ROLE_LABEL } from '../AppShell/nav.config.js';

export default function Sidebar({ active, open = false, onClose, currentPatientId = null }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const groups = NAV[user?.role] || [];
  const roleLabel = ROLE_LABEL[user?.role] || '';

  function handleLogout() {
    logout();
    navigate('/login');
  }

  const position = open ? 'fixed left-0 top-0 z-[70] flex h-screen' : 'sticky top-0 hidden h-screen md:flex';

  return (
    <aside
      className={`no-print ${position} w-64 shrink-0 flex-col border-r border-slate-200 bg-white`}
      aria-label="Main navigation"
    >
      <div className="flex items-center gap-3 px-5 py-5">
        <div className="grid h-11 w-11 place-items-center rounded-xl bg-brand-600 font-bold text-white shadow-lift">CQ</div>
        <div>
          <p className="font-extrabold leading-tight">Clinic Queue</p>
          <p className="text-[11px] uppercase tracking-widest text-slate-500">{roleLabel} panel</p>
        </div>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-3">
        {groups.map((g) => (
          <div key={g.group}>
            <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-widest text-slate-400">{g.group}</p>
            <div className="space-y-1">
              {g.items.map((item) => {
                const on = item.label === active;
                if (item.current && currentPatientId == null) {
                  return (
                    <span
                      key={item.label}
                      aria-disabled="true"
                      title="Nobody is in the room"
                      className="flex cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-400"
                    >
                      <Icon name={item.icon} />
                      {item.label}
                    </span>
                  );
                }
                const to = item.current ? `/doctor/patients/${currentPatientId}` : item.href;
                return (
                  <Link
                    key={item.label}
                    to={to}
                    onClick={onClose}
                    aria-current={on ? 'page' : undefined}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${
                      on
                        ? 'bg-brand-600 font-semibold text-white shadow-lift'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon name={item.icon} />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="m-3 flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
        <div className="grid h-10 w-10 place-items-center rounded-full bg-brand-600 text-sm font-bold text-white">
          {initials(user?.name)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{user?.name}</p>
          <p className="text-[11px] uppercase tracking-wider text-slate-500">{roleLabel}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          title="Log out"
          aria-label="Log out"
          className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-white hover:text-slate-800"
        >
          <Icon name="logout" />
        </button>
      </div>
    </aside>
  );
}
