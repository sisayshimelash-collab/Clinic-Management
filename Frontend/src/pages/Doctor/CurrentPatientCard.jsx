import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Avatar from '../../components/Avatar/Avatar.jsx';
import CardHeader from '../../components/CardHeader/CardHeader.jsx';
import Stepper from '../../components/Stepper/Stepper.jsx';
import { formatClockTime } from '../../lib/queue-stats.js';
import { formatPhone } from '../../lib/phone.js';
import { formatAge, formatSex } from '../../lib/patient.js';
import { getMedicalInfo } from '../../services/medical/medical.service.js';

const MAIN = 'min-h-[44px] rounded-xl bg-brand-600 px-6 py-3 font-semibold text-white shadow-lift hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60';
const SECOND = 'min-h-[44px] rounded-xl border border-slate-300 px-5 py-3 font-semibold hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60';

// FR-18: the allergy warning for the patient in the room. A failed load says so instead of showing nothing.
function AllergyLine({ patientId }) {
  const [state, setState] = useState({ allergies: null, failed: false });
  useEffect(() => {
    let live = true;
    setState({ allergies: null, failed: false });
    getMedicalInfo(patientId).then(
      (info) => live && setState({ allergies: info.allergies, failed: false }),
      () => live && setState({ allergies: null, failed: true }),
    );
    return () => {
      live = false;
    };
  }, [patientId]);

  if (state.failed) return <p role="alert" className="mt-3 rounded-xl bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800">Allergies could not be loaded</p>;
  if (!state.allergies || state.allergies.length === 0) return null;
  return (
    <p role="alert" className="mt-3 rounded-xl bg-red-600 px-4 py-2.5 text-sm text-white">
      <b className="uppercase tracking-wide">Allergies:</b> {state.allergies.join(', ')}
    </p>
  );
}

// The patient in the room (called or in consultation) with the buttons the server would accept.
export default function CurrentPatientCard({ visit, busy, onStart, onComplete, onRecall, onSkip }) {
  if (!visit) {
    return (
      <div className="self-start rounded-2xl border border-slate-200/80 bg-white shadow-card xl:col-span-2">
        <CardHeader title="Current patient" meta="Visit progress" />
        <div className="p-6 py-10 text-center">
          <p className="font-semibold">No current patient</p>
          <p className="text-sm text-slate-500">Press Call Next when you are ready.</p>
        </div>
      </div>
    );
  }
  const { patient } = visit;
  const called = visit.status === 'called';
  return (
    <div className="self-start rounded-2xl border border-slate-200/80 bg-white shadow-card xl:col-span-2">
      <CardHeader title="Current patient" meta="Visit progress" />
      <div className="p-6">
        <Stepper status={visit.status} />
        <div className="mt-6 flex flex-wrap items-center gap-5">
          <Avatar name={patient.full_name} size="lg" />
          <div className="min-w-[12rem] flex-1">
            <p className="text-xl font-bold">
              <span className="mr-2 text-brand-700">#{visit.queue_number}</span>
              {patient.full_name}
            </p>
            <p className="text-slate-500">
              {formatAge(patient)} · {formatSex(patient.sex)}
              {patient.phone ? ` · ${formatPhone(patient.phone)}` : ''}
            </p>
            <p className="mt-1 text-sm">
              Reason: <b>{visit.reason}</b>
            </p>
          </div>
          {called && visit.notified_at ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
              <b>✓ Patient notified</b>
              <br />
              <span className="text-xs">by reception at {formatClockTime(visit.notified_at)}</span>
            </div>
          ) : null}
        </div>
        <AllergyLine patientId={patient.id} />
        <div className="mt-6 flex flex-wrap gap-3">
          {called ? (
            <>
              <button type="button" onClick={() => onStart(visit)} disabled={busy} className={MAIN}>
                Start consultation
              </button>
              <button type="button" onClick={() => onRecall(visit)} disabled={busy} className={SECOND}>
                Recall
              </button>
              <button type="button" onClick={() => onSkip(visit)} disabled={busy} className={SECOND}>
                Skip
              </button>
            </>
          ) : (
            <button type="button" onClick={() => onComplete(visit)} disabled={busy} className={MAIN}>
              Complete
            </button>
          )}
          <Link to={`/doctor/patients/${patient.id}`} className={`${SECOND} inline-flex items-center`}>
            Open profile →
          </Link>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          {called ? <>After <b>Start</b>, the main button becomes <b>Complete</b>.</> : 'Complete needs no notes.'}
        </p>
      </div>
    </div>
  );
}
