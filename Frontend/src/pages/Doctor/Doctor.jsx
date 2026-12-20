import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import AppShell from '../../components/AppShell/AppShell.jsx';
import ErrorState from '../../components/ErrorState/ErrorState.jsx';
import QuickAction from '../../components/QuickAction/QuickAction.jsx';
import Modal from '../../components/Modal/Modal.jsx';
import PatientSearch from '../../components/RegistrationPanel/PatientSearch.jsx';
import SectionHeading from '../../components/SectionHeading/SectionHeading.jsx';
import StatTile from '../../components/StatTile/StatTile.jsx';
import { useToast } from '../../components/Toast/ToastProvider.jsx';
import { useQueue } from '../../hooks/useQueue.js';
import { formatAge, formatSex } from '../../lib/patient.js';
import { formatClockTime } from '../../lib/queue-stats.js';
import { callNext, completeVisit, recallVisit, skipVisit, startVisit } from '../../services/visits/visits.service.js';
import CurrentPatientCard from './CurrentPatientCard.jsx';
import SkippedList from './SkippedList.jsx';
import WaitingList from './WaitingList.jsx';

const HERO_MAIN = 'min-h-[44px] rounded-xl bg-white px-6 py-3 font-semibold text-brand-700 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-60';

// The doctor runs the queue from here. Nothing changes on screen until the server answers.
export default function Doctor() {
  const toast = useToast();
  const { visits, loading, error, connected, reload, upsert } = useQueue();
  const [busy, setBusy] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const { hash } = useLocation();
  const navigate = useNavigate();
  const busyRef = useRef(false); // blocks a second click before React re-renders

  const current = visits.find((v) => v.status === 'called' || v.status === 'in_consultation');
  const waiting = visits.filter((v) => v.status === 'waiting');
  const skipped = visits.filter((v) => v.status === 'skipped');
  const completed = visits.filter((v) => v.status === 'completed').length;
  const nextUp = waiting[0];

  const canCall = !loading && connected && !current && waiting.length > 0 && !busy;
  const canRecall = !loading && connected && !current && !busy;
  const disabled = busy || !connected;

  // The sidebar's "Find patient" link is /doctor#find.
  useEffect(() => {
    if (hash === '#find') setFindOpen(true);
  }, [hash]);

  function closeFind() {
    setFindOpen(false);
    if (hash === '#find') navigate('/doctor', { replace: true });
  }

  async function run(action, message) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const visit = await action();
      upsert(visit);
      toast.show(message(visit));
    } catch (err) {
      toast.show(err.message || 'Something went wrong.', 'error');
      if (err.status === 409 || err.status === 404) reload(); // someone else changed the queue
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const doCallNext = () => canCall && run(callNext, (v) => `Called #${v.queue_number} ${v.patient.full_name}`);
  const doStart = (v) => run(() => startVisit(v.id), () => `Consultation started: #${v.queue_number}`);
  const doComplete = (v) => run(() => completeVisit(v.id), () => `Completed: #${v.queue_number} ${v.patient.full_name}`);
  const doSkip = (v) => run(() => skipVisit(v.id), () => `Skipped #${v.queue_number}`);
  const doRecall = (v) => run(() => recallVisit(v.id), (r) => `Recalled #${r.queue_number} ${r.patient.full_name}`);

  let heroMain = null;
  if (!loading) {
    if (!current) {
      heroMain = (
        <button type="button" onClick={doCallNext} disabled={!canCall} className={HERO_MAIN}>
          Call Next
        </button>
      );
    } else if (current.status === 'called') {
      heroMain = (
        <button type="button" onClick={() => doStart(current)} disabled={disabled} className={HERO_MAIN}>
          Start consultation
        </button>
      );
    } else {
      heroMain = (
        <button type="button" onClick={() => doComplete(current)} disabled={disabled} className={HERO_MAIN}>
          Complete
        </button>
      );
    }
  }

  const nowServingHint = current
    ? current.status === 'called'
      ? `Called ${formatClockTime(current.called_at)}`
      : `Started ${formatClockTime(current.started_at)}`
    : '';

  return (
    <AppShell active="Dashboard" breadcrumb="Dashboard" connected={connected} currentPatientId={current?.patient?.id ?? null}>
      {error ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white shadow-card">
          <ErrorState title="Could not load the queue" description={error} onRetry={reload} />
        </div>
      ) : null}

      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-700 via-brand-600 to-violet-500 p-7 text-white shadow-lift">
        <div className="absolute -right-10 -top-16 h-56 w-56 rounded-full bg-white/10" />
        <div className="absolute -bottom-20 right-24 h-48 w-48 rounded-full bg-white/10" />
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          {loading ? (
            <p className="text-white/80">Loading today’s queue…</p>
          ) : current ? (
            <div className="flex items-center gap-5">
              <div className="grid h-20 w-20 place-items-center rounded-2xl bg-white/15 text-4xl font-extrabold backdrop-blur">{current.queue_number}</div>
              <div>
                <p className="text-sm text-white/80">Now serving</p>
                <h1 className="text-3xl font-extrabold">{current.patient.full_name}</h1>
                <p className="text-white/90">
                  {formatAge(current.patient)} · {{ F: 'Female', M: 'Male' }[formatSex(current.patient.sex)] ?? 'Sex not recorded'} · {current.reason}
                </p>
              </div>
            </div>
          ) : (
            <div>
              <p className="text-sm text-white/80">Now serving</p>
              <h1 className="text-3xl font-extrabold">No patient in the room</h1>
              <p className="text-white/90">
                {nextUp ? `Next in line: #${nextUp.queue_number} ${nextUp.patient.full_name}` : 'No patients are waiting.'}
              </p>
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            {heroMain}
            {current ? (
              <Link to={`/doctor/patients/${current.patient.id}`} className="inline-flex min-h-[44px] items-center rounded-xl bg-white/15 px-5 py-3 font-semibold hover:bg-white/25">
                Open profile →
              </Link>
            ) : null}
          </div>
        </div>
      </div>

      <section>
        <SectionHeading title="Overview" description="Today at a glance." />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile icon="clock" tone="sky" label="Waiting" value={loading ? '—' : waiting.length} hint={!loading && nextUp ? `Next: #${nextUp.queue_number} ${nextUp.patient.full_name}` : ''} />
          <StatTile icon="stetho" tone="violet" label="Now serving" value={loading || !current ? '—' : `#${current.queue_number}`} hint={nowServingHint} />
          <StatTile icon="check" tone="emerald" label="Completed today" value={loading ? '—' : completed} />
          <StatTile
            icon="skip"
            tone="amber"
            label="Skipped"
            value={loading ? '—' : skipped.length}
            hint={!loading && skipped[0] ? `#${skipped[0].queue_number} ${skipped[0].patient.full_name}` : ''}
          />
        </div>
      </section>

      <section>
        <SectionHeading title="Quick Actions" description="Call Next is locked while a patient is active." />
        <div className="grid gap-4 md:grid-cols-2">
          {current ? (
            <QuickAction
              icon="stetho"
              tone="emerald"
              title="Continue current patient"
              description={`#${current.queue_number} ${current.patient.full_name}`}
              href={`/doctor/patients/${current.patient.id}`}
            />
          ) : null}
          <QuickAction icon="search" tone="sky" title="Find a patient" description="Open any patient's profile" onClick={() => setFindOpen(true)} />
          <QuickAction
            icon="volume"
            tone={canCall ? 'violet' : 'slate'}
            title="Call next patient"
            description={
              current ? 'Finish or skip the current patient first' : waiting.length === 0 ? 'No patients are waiting.' : `Next in line: #${nextUp.queue_number} ${nextUp.patient.full_name}`
            }
            onClick={doCallNext}
            disabled={!canCall}
          />
          <QuickAction
            icon="skip"
            tone="amber"
            title="Recall a skipped patient"
            description={skipped.length === 0 ? 'Nobody has been skipped' : `#${skipped[0].queue_number} ${skipped[0].patient.full_name}`}
            onClick={() => doRecall(skipped[0])}
            disabled={!canRecall || skipped.length === 0}
          />
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <CurrentPatientCard visit={loading ? null : current} busy={disabled} onStart={doStart} onComplete={doComplete} onRecall={doRecall} onSkip={doSkip} />
        <div className="min-w-0 space-y-6 self-start">
          <WaitingList visits={waiting} loading={loading} />
          <SkippedList visits={skipped} canRecall={canRecall} busy={disabled} onRecall={doRecall} />
        </div>
      </section>
      <Modal open={findOpen} onClose={closeFind} title="Find a patient" size="md">
        <PatientSearch
          stepLabel={false}
          emptyMessage="No patient found."
          onSelect={(p) => {
            setFindOpen(false);
            navigate(`/doctor/patients/${p.id}`);
          }}
        />
      </Modal>
    </AppShell>
  );
}
