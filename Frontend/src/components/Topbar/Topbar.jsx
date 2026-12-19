import Icon from '../Icon/Icon.jsx';
import LiveChip from '../LiveChip/LiveChip.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { ROLE_LABEL } from '../AppShell/nav.config.js';

// The patient search box from the design is not built in version 1.
export default function Topbar({ breadcrumb, connected = true, actions, onMenu }) {
  const { user } = useAuth();
  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-5 lg:px-8">
        <button
          type="button"
          onClick={onMenu}
          aria-label="Open menu"
          className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 md:hidden"
        >
          <Icon name="menu" />
        </button>
        <nav className="hidden text-sm text-slate-500 sm:block" aria-label="Breadcrumb">
          {ROLE_LABEL[user?.role]} <span className="mx-1 text-slate-300">/</span>
          <span className="font-semibold text-slate-800">{breadcrumb}</span>
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <LiveChip connected={connected} />
          {actions}
        </div>
      </div>
    </header>
  );
}
