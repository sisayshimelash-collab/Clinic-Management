import { formatPhone } from '../../lib/phone.js';

// The permanent patient ID card, business-card size (85.6 x 54 mm). It never shows the queue number,
// age, phone, sex or reason. Clinic details come from the server; nothing is hard-coded here.
export default function IdCard({ clinic, patient, loading = false }) {
  return (
    <div
      id="idCard"
      className="relative flex aspect-[85.6/54] w-full overflow-hidden rounded-2xl bg-white shadow-2xl"
    >
      <div className="flex w-[38%] flex-col bg-gradient-to-b from-brand-700 via-brand-600 to-violet-500 p-4 text-white">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-white/20 text-sm font-bold">CQ</div>
        {loading || !clinic ? (
          <div className="mt-3 animate-pulse space-y-2" role="status" aria-label="Loading clinic details">
            <div className="h-3 w-4/5 rounded bg-white/30" />
            <div className="h-3 w-3/5 rounded bg-white/30" />
            <div className="mt-6 h-2 w-full rounded bg-white/25" />
            <div className="h-2 w-2/3 rounded bg-white/25" />
          </div>
        ) : (
          <>
            <p className="mt-3 text-[12px] font-extrabold leading-tight">{clinic.name}</p>
            <div className="mt-auto space-y-1 text-[9.5px] leading-snug text-white/90">
              <p>{clinic.address}</p>
              <p className="font-semibold">{formatPhone(clinic.phone)}</p>
            </div>
          </>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col p-4">
        <p className="text-[9px] font-semibold uppercase tracking-[.2em] text-slate-400">Patient ID card</p>
        <p className="mt-2 font-mono text-[26px] font-extrabold leading-none tracking-wider text-brand-700">
          {patient.patient_number}
        </p>
        <p className="mt-3 line-clamp-2 break-words text-[15px] font-bold leading-tight text-slate-900">
          {patient.full_name}
        </p>
        <p className="mt-auto text-[9px] leading-snug text-slate-500">
          Please bring this card on every visit.
          <br />
          If found, call the clinic.
        </p>
      </div>
    </div>
  );
}
