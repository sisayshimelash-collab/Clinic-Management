import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import AppShell from '../../components/AppShell/AppShell.jsx';
import ErrorState from '../../components/ErrorState/ErrorState.jsx';
import Skeleton from '../../components/Skeleton/Skeleton.jsx';
import { useToast } from '../../components/Toast/ToastProvider.jsx';
import { useQueue } from '../../hooks/useQueue.js';
import { usePatientProfile } from '../../hooks/usePatientProfile.js';
import { completeVisit, startVisit } from '../../services/visits/visits.service.js';
import AllergyBanner from './AllergyBanner.jsx';
import MedicalInfoCard from './MedicalInfoCard.jsx';
import PatientHeader from './PatientHeader.jsx';
import ProfileTabs from './ProfileTabs.jsx';
import VisitHistory from './VisitHistory.jsx';

const ORDER = ['in_consultation', 'called', 'waiting'];

// Today's visit for this patient: the one in the room first, then called, then waiting.
function pickTodayVisit(visits, patientId) {
  const mine = visits.filter((v) => v.patient?.id === patientId && v.status !== 'cancelled');
  for (const status of ORDER) {
    const found = mine.find((v) => v.status === status);
    if (found) return found;
  }
  return mine[mine.length - 1] ?? null;
}

function NotFound() {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white shadow-card">
      <ErrorState title="Patient not found" description="There is no patient with this number." />
      <p className="pb-6 text-center">
        <Link to="/doctor" className="font-semibold text-brand-700 hover:underline">Back to the doctor dashboard</Link>
      </p>
    </div>
  );
}

// Allergies first, then the patient, medical info and past visits. Medical data stays in this page's
// state only: never in the URL, storage or the console.
export default function PatientProfile() {
  const { id: rawId } = useParams();
  const patientId = /^[1-9]\d{0,9}$/.test(rawId ?? '') ? Number(rawId) : null;
  const toast = useToast();
  const queue = useQueue();
  const profile = usePatientProfile(patientId);
  const [picked, setPicked] = useState(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const flushNotes = useRef(null); // set by the open notes editor; saves what is on screen and says if it worked

  const todayVisit = patientId ? pickTodayVisit(queue.visits, patientId) : null;
  const current = queue.visits.find((v) => v.status === 'called' || v.status === 'in_consultation');
  const history = profile.history.data ?? [];
  const activeToday = history.find((v) => v.id === todayVisit?.id && (v.status === 'in_consultation' || v.status === 'called'));
  const chosen = history.find((v) => v.id === picked) ?? activeToday ?? history[0] ?? null;
  // The queue is live, the history is reloaded after actions: for today's visit trust the queue's status.
  const selected = chosen && todayVisit && chosen.id === todayVisit.id ? { ...chosen, status: todayVisit.status } : chosen;

  async function run(action, message) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const visit = await action();
      queue.upsert(visit);
      toast.show(message(visit));
      profile.reloadHistory({ quiet: true });
    } catch (err) {
      toast.show(err.message || 'Something went wrong.', 'error');
      if (err.status === 409 || err.status === 404) queue.reload();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  const doStart = (v) => run(() => startVisit(v.id), () => `Consultation started: #${v.queue_number}`);
  // Complete saves unsaved notes first, then completes even if that save failed (FR-22). Nothing is lost
  // silently: a failed save is reported.
  const doComplete = async (v) => {
    const saved = await (flushNotes.current?.() ?? true);
    if (!saved) toast.show('Notes were not saved. Press Retry in the Notes tab.', 'error');
    await run(() => completeVisit(v.id), () => `Completed: #${v.queue_number}`);
  };
  // Another visit is selected only after the notes on screen are saved; if saving fails we stay here.
  async function selectVisit(id) {
    if (id === selected?.id) return;
    const saved = await (flushNotes.current?.() ?? true);
    if (!saved) {
      toast.show('The notes are not saved yet. Press Retry before switching visits.', 'error');
      return;
    }
    setPicked(id);
  }

  const { patient } = profile;
  const notFound = patientId === null || patient.error?.status === 404;
  const isCurrent = current?.patient?.id === patientId;

  return (
    <AppShell
      active={isCurrent ? 'Current patient' : 'Find patient'}
      breadcrumb={patient.data ? `Patients / ${patient.data.full_name}` : 'Patients'}
      connected={queue.connected}
      currentPatientId={current?.patient?.id ?? null}
    >
      {notFound ? (
        <NotFound />
      ) : (
        <>
          <AllergyBanner allergies={profile.medical.data?.allergies} />

          {patient.loading ? (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card"><Skeleton rows={1} /></div>
          ) : patient.error ? (
            <div className="rounded-2xl border border-slate-200/80 bg-white shadow-card">
              <ErrorState title="Could not load the patient" description={patient.error.message} onRetry={profile.reloadPatient} />
            </div>
          ) : (
            <PatientHeader
              patient={patient.data}
              bloodType={profile.medical.data?.blood_type}
              visit={todayVisit}
              busy={busy || !queue.connected}
              onStart={doStart}
              onComplete={doComplete}
            />
          )}

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="min-w-0 space-y-6 self-start">
              <MedicalInfoCard
                patientId={patientId}
                section={profile.medical}
                connected={queue.connected}
                onSaved={profile.setMedical}
                onRetry={profile.reloadMedical}
              />
              <VisitHistory
                section={profile.history}
                selectedId={selected?.id}
                onSelect={selectVisit}
                onRetry={profile.reloadHistory}
              />
            </div>
            <ProfileTabs
              visit={selected}
              connected={queue.connected}
              busy={busy}
              flushRef={flushNotes}
              onStart={todayVisit?.status === 'called' && selected?.id === todayVisit.id ? () => doStart(todayVisit) : undefined}
            />
          </div>
        </>
      )}
    </AppShell>
  );
}
