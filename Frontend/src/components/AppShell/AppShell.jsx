import { useState } from 'react';
import Sidebar from '../Sidebar/Sidebar.jsx';
import Topbar from '../Topbar/Topbar.jsx';
import ConnectionBanner from '../ConnectionBanner/ConnectionBanner.jsx';

export default function AppShell({ active, breadcrumb, connected = true, actions, currentPatientId = null, children }) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="flex">
      <Sidebar active={active} currentPatientId={currentPatientId} open={drawerOpen} onClose={() => setDrawerOpen(false)} />
      {drawerOpen ? (
        <div
          data-testid="drawer-backdrop"
          className="no-print fixed inset-0 z-[60] bg-slate-900/45 md:hidden"
          onClick={() => setDrawerOpen(false)}
        />
      ) : null}
      <main className="min-w-0 flex-1">
        <Topbar breadcrumb={breadcrumb ?? active} connected={connected} actions={actions} onMenu={() => setDrawerOpen(true)} />
        <ConnectionBanner connected={connected} />
        <div className="mx-auto max-w-7xl space-y-8 px-5 py-6 lg:px-8">{children}</div>
      </main>
    </div>
  );
}
