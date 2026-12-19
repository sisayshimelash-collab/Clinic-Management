import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import AppShell from '../../components/AppShell/AppShell.jsx';
import RegistrationPanel from '../../components/RegistrationPanel/RegistrationPanel.jsx';
import { useQueue } from '../../hooks/useQueue.js';

// The reception dashboard. T-23 adds the call alert, hero, stat tiles and the queue around the panel.
export default function Reception() {
  const { connected } = useQueue();
  const { hash } = useLocation();

  // The sidebar links to /reception#register and #queue.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }, [hash]);

  return (
    <AppShell active="Dashboard" breadcrumb="Dashboard" connected={connected}>
      <div className="max-w-xl">
        <RegistrationPanel id="register" disabled={!connected} />
      </div>
    </AppShell>
  );
}
