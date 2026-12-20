import Stepper from '../../components/Stepper/Stepper.jsx';
import { formatAge, initials } from '../../lib/patient.js';
import { formatPhone } from '../../lib/phone.js';

const MAIN = 'min-h-[44px] rounded-xl bg-brand-600 px-5 py-3 font-semibold text-white shadow-lift hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60';
const CHIP = 'rounded-full px-3 py-1';
const SEX = { female: 'Female', male: 'Male' };

// Name, chips and, when the patient has a visit today, the live stepper and its main button.
export default function PatientHeader({ patient, bloodType, visit, busy, onStart, onComplete }) {
  const age = formatAge(patient);
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
      <div className="flex flex-wrap items-center gap-5">
        <span
          aria-hidden="true"
          className="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-violet-500 text-xl font-extrabold text-white"
        >
          {initials(patient.full_name)}
        </span>
        <div className="min-w-[14rem] flex-1">
          <h1 className="text-2xl font-extrabold">{patient.full_name}</h1>
          <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
            {age !== '—' ? <span className={`${CHIP} bg-slate-100 text-slate-700`}>{age.replace(' y', ' years')}</span> : null}
            {SEX[patient.sex] ? <span className={`${CHIP} bg-slate-100 text-slate-700`}>{SEX[patient.sex]}</span> : null}
            {patient.phone ? <span className={`${CHIP} bg-slate-100 text-slate-700`}>{formatPhone(patient.phone)}</span> : null}
            <span className={`${CHIP} bg-brand-100 font-mono text-brand-700`}>{patient.patient_number}</span>
            {bloodType ? <span className={`${CHIP} bg-rose-100 text-rose-700`}>Blood type {bloodType}</span> : null}
          </div>
        </div>
        {visit?.status === 'called' ? (
          <button type="button" onClick={() => onStart(visit)} disabled={busy} className={MAIN}>
            Start consultation
          </button>
        ) : null}
        {visit?.status === 'in_consultation' ? (
          <button type="button" onClick={() => onComplete(visit)} disabled={busy} className={MAIN}>
            Complete visit
          </button>
        ) : null}
      </div>
      {visit ? (
        <div className="mt-6">
          <Stepper status={visit.status} />
        </div>
      ) : null}
    </div>
  );
}
