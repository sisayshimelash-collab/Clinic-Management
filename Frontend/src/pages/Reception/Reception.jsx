import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import AppShell from '../../components/AppShell/AppShell.jsx';
import CallAlert from '../../components/CallAlert/CallAlert.jsx';
import Icon from '../../components/Icon/Icon.jsx';
import IdCardDialog from '../../components/IdCardDialog/IdCardDialog.jsx';
import QueuePanel from '../../components/QueuePanel/QueuePanel.jsx';
import QuickAction from '../../components/QuickAction/QuickAction.jsx';
import RegistrationPanel from '../../components/RegistrationPanel/RegistrationPanel.jsx';
import SectionHeading from '../../components/SectionHeading/SectionHeading.jsx';
import StatTile from '../../components/StatTile/StatTile.jsx';
import { useToast } from '../../components/Toast/ToastProvider.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useMute } from '../../hooks/useMute.js';
import { useQueue } from '../../hooks/useQueue.js';
import { formatClockTime, formatLongDate, greeting, pendingCall, queueStats } from '../../lib/queue-stats.js';
import { cancelVisit, markNotified } from '../../services/visits/visits.service.js';

const dash = (loading, value) => (loading ? '—' : value);

function focusSearch() {
  const panel = document.getElementById('register');
  panel?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  panel?.querySelector('input')?.focus({ preventScroll: true });
}

// The reception dashboard: call alert, hero, live counts, registration and today's queue.
export default function Reception() {
  const { user } = useAuth();
  const toast = useToast();
  const { hash } = useLocation();
  const { muted, toggle } = useMute();
  const { visits, loading, error, connected, reload, upsert } = useQueue();
  const [notifyingId, setNotifyingId] = useState(null);
  const [card, setCard] = useState(null);

  // The sidebar links to /reception#register and #queue.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }, [hash]);

  const stats = queueStats(visits);
  const pending = pendingCall(visits);

  const notify = useCallback(
    async (visit) => {
      setNotifyingId(visit.id);
      try {
        upsert(await markNotified(visit.id));
        toast.show(`Doctor informed: #${visit.queue_number} notified`);
      } catch (err) {
        toast.show(err.message || 'Could not mark the patient as notified.', 'error');
        if (err.status === 409) reload(); // the doctor already changed this visit
      } finally {
        setNotifyingId(null);
      }
    },
    [upsert, reload, toast],
  );

  // The row changes only after the server confirms, through the returned visit.
  async function cancel(visit) {
    try {
      upsert(await cancelVisit(visit.id));
    } catch (err) {
      if (err.status === 409 || err.status === 404) reload();
      throw err;
    }
    toast.show(`Visit #${visit.queue_number} cancelled`);
  }

  const firstName = (user?.name || '').split(' ')[0];
  const topActions = (
    <>
      <button
        type="button"
        onClick={toggle}
        aria-pressed={muted}
        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm hover:bg-slate-50"
      >
        <Icon name={muted ? 'volumeoff' : 'bell'} className="h-4 w-4" />
        <span>{muted ? 'Muted' : 'Sound on'}</span>
      </button>
      <button
        type="button"
        onClick={reload}
        aria-label="Refresh"
        className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50"
      >
        <Icon name="refresh" className="h-4 w-4" />
      </button>
    </>
  );

  const waitingText = `${stats.waiting} ${stats.waiting === 1 ? 'patient is' : 'patients are'} waiting.`;

  return (
    <AppShell active="Dashboard" breadcrumb="Dashboard" connected={connected} actions={topActions}>
      <CallAlert visit={pending} muted={muted} busy={pending ? notifyingId === pending.id : false} disabled={!connected} onNotified={notify} />

      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-700 via-brand-600 to-violet-500 p-7 text-white shadow-lift">
        <div className="absolute -right-10 -top-16 h-56 w-56 rounded-full bg-white/10" />
        <div className="absolute -bottom-20 right-24 h-48 w-48 rounded-full bg-white/10" />
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div>
            <p className="text-sm text-white/80">{formatLongDate()}</p>
            <h1 className="mt-1 text-3xl font-extrabold">
              {greeting()}
              {firstName ? `, ${firstName}` : ''}
            </h1>
            <p className="mt-2 text-white/90">
              {loading ? 'Loading today’s queue…' : (
                <>
                  {waitingText} Next queue number: <b>#{stats.nextNumber}</b>.
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={focusSearch} className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 font-semibold text-brand-700 hover:bg-brand-50">
              <Icon name="userplus" className="h-4 w-4" />
              Register a visit
            </button>
            <a href="#queue" className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-5 py-3 font-semibold hover:bg-white/25">
              <Icon name="list" className="h-4 w-4" />
              View queue
            </a>
          </div>
        </div>
      </div>

      <section>
        <SectionHeading title="Overview" description="Live counts for today. Updates as the queue changes." />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <StatTile icon="list" tone="violet" label="Visits today" value={dash(loading, stats.total)} hint={!loading && stats.firstRegisteredAt ? `Since ${formatClockTime(stats.firstRegisteredAt)}` : ''} />
          <StatTile
            icon="clock"
            tone="sky"
            label="Waiting"
            value={dash(loading, stats.waiting)}
            hint={!loading && stats.nextWaiting ? `Next: #${stats.nextWaiting.queue_number} ${stats.nextWaiting.patient.full_name}` : ''}
          />
          <StatTile
            icon="bell"
            tone="amber"
            label="Called / in room"
            value={dash(loading, stats.inRoom)}
            hint={!loading && stats.firstInRoom ? `#${stats.firstInRoom.queue_number} ${stats.firstInRoom.patient.full_name}` : ''}
          />
          <StatTile icon="check" tone="emerald" label="Completed" value={dash(loading, stats.completed)} />
          <StatTile
            icon="skip"
            tone="slate"
            label="Skipped / cancelled"
            value={dash(loading, stats.skipped + stats.cancelled)}
            hint={!loading && stats.skipped + stats.cancelled > 0 ? `${stats.skipped} skipped, ${stats.cancelled} cancelled` : ''}
          />
        </div>
      </section>

      <section>
        <SectionHeading title="Quick Actions" description="The things you do most, one click away." />
        <div className="grid gap-4 md:grid-cols-2">
          <QuickAction icon="userplus" tone="violet" title="Register a visit" description="Search or create a patient and join the queue" onClick={focusSearch} />
          <QuickAction icon="search" tone="sky" title="Find a patient" description="Search by name, phone or patient number" onClick={focusSearch} />
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        <div className="min-w-0 xl:col-span-2">
          <RegistrationPanel id="register" disabled={!connected} />
        </div>
        <div className="grid min-w-0 grid-cols-1 xl:col-span-3">
          <QueuePanel
            visits={visits}
            loading={loading}
            error={error}
            offline={!connected}
            notifyingId={notifyingId}
            onRetry={reload}
            onRegister={focusSearch}
            onCard={(v) => setCard({ patient: v.patient, queueNumber: v.queue_number })}
            onCancel={cancel}
            onNotified={notify}
          />
        </div>
      </section>

      <IdCardDialog open={Boolean(card)} onClose={() => setCard(null)} patient={card?.patient} queueNumber={card?.queueNumber} />
    </AppShell>
  );
}
