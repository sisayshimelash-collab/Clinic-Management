import { useEffect, useRef, useState } from 'react';
import Avatar from '../Avatar/Avatar.jsx';
import CardHeader from '../CardHeader/CardHeader.jsx';
import IdCardDialog from '../IdCardDialog/IdCardDialog.jsx';
import { useToast } from '../Toast/ToastProvider.jsx';
import EditPatientModal from './EditPatientModal.jsx';
import NewPatientForm from './NewPatientForm.jsx';
import PatientSearch from './PatientSearch.jsx';
import { createPatient } from '../../services/patients/patients.service.js';
import { createVisit } from '../../services/visits/visits.service.js';
import { AGE_OR_BIRTH, EMPTY_PATIENT, errorsFromServer, toCreatePayload, validatePatient } from '../../lib/patient-form.js';
import { formatAge, formatSex } from '../../lib/patient.js';

const REASON_MIN = 2;

// Reception registers a visit: find or add the patient, give the reason, press Register.
export default function RegistrationPanel({ id = 'register', disabled = false }) {
  const toast = useToast();
  const searchRef = useRef(null);
  const reasonRef = useRef(null);

  const [selected, setSelected] = useState(null);
  const [values, setValues] = useState(EMPTY_PATIENT);
  const [touched, setTouched] = useState({});
  const [reason, setReason] = useState('');
  const [reasonTouched, setReasonTouched] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [card, setCard] = useState(null); // { patient, queueNumber } after a new patient is registered

  // Choosing a patient moves straight to the reason, so the keyboard path stays short.
  useEffect(() => {
    if (selected) reasonRef.current?.focus();
  }, [selected]);

  const clientErrors = selected ? {} : validatePatient(values);
  const reasonOk = reason.trim().length >= REASON_MIN;
  const ready = (selected || Object.keys(clientErrors).length === 0) && reasonOk;
  const canSubmit = ready && !submitting && !disabled;

  // Show a message once the user has been at that field. The age-or-birth-date rule shows as soon as
  // the user has moved on to the birth date or the reason.
  const shown = {};
  for (const [field, message] of Object.entries(clientErrors)) {
    const rule = field === 'age' && message === AGE_OR_BIRTH;
    if (touched[field] || (rule && (touched.birth_date || reasonTouched))) shown[field] = message;
  }
  for (const [field, message] of Object.entries(serverErrors)) if (message && !shown[field]) shown[field] = message;

  function changeField(field, value) {
    setValues((v) => ({ ...v, [field]: value }));
    setServerErrors((e) => ({ ...e, [field]: undefined }));
  }

  function resetForm() {
    setSelected(null);
    setValues(EMPTY_PATIENT);
    setTouched({});
    setReason('');
    setReasonTouched(false);
    setServerErrors({});
    setTimeout(() => searchRef.current?.focus(), 0);
  }

  async function register() {
    if (!canSubmit) return;
    setSubmitting(true);
    setServerErrors({});
    let patient = selected;
    let createdNow = false;
    try {
      if (!patient) {
        patient = await createPatient(toCreatePayload(values));
        createdNow = true;
      }
      let visit;
      try {
        visit = await createVisit({ patient_id: patient.id, reason: reason.trim() });
      } catch (err) {
        if (!createdNow) throw err;
        // The patient exists now. Keep them selected so a retry cannot create a duplicate.
        setSelected(patient);
        setValues(EMPTY_PATIENT);
        setTouched({});
        toast.show('Patient saved, but the visit was not registered. Press Register visit again.', 'error');
        return;
      }
      toast.show(`Visit registered: queue number #${visit.queue_number}`);
      if (createdNow) setCard({ patient, queueNumber: visit.queue_number });
      else resetForm();
    } catch (err) {
      const fields = errorsFromServer(err);
      if (fields.reason) setReasonTouched(true);
      setServerErrors(fields);
      toast.show(err.message || 'Could not register the visit.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  function closeCard() {
    setCard(null);
    resetForm();
  }

  const hint = disabled
    ? 'Waiting for the connection. Registering is paused.'
    : !ready && !submitting
      ? selected
        ? 'Enter the reason for the visit.'
        : 'Choose a patient or fill in the new patient details, then enter the reason.'
      : null;

  return (
    <div id={id} className="self-start rounded-2xl border border-slate-200/80 bg-white shadow-card">
      <CardHeader title="Register visit" meta="Three quick steps" />
      <form
        className="space-y-6 p-5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          register();
        }}
      >
        {selected ? (
          <div>
            <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <span className="grid h-6 w-6 place-items-center rounded-full bg-brand-600 text-xs text-white">1</span>
              Patient
            </p>
            <div className="flex items-center gap-3 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2.5">
              <Avatar name={selected.full_name} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{selected.full_name}</p>
                <p className="truncate text-sm text-slate-600">
                  {selected.patient_number} · {formatAge(selected)} · {formatSex(selected.sex)}
                </p>
              </div>
              <button type="button" onClick={() => setEditing(true)} disabled={submitting} className="text-sm font-semibold text-brand-700 hover:underline disabled:opacity-50">
                Edit details
              </button>
              <button type="button" onClick={resetForm} disabled={submitting} className="text-sm font-semibold text-slate-600 hover:underline disabled:opacity-50">
                Change
              </button>
            </div>
          </div>
        ) : (
          <>
            <PatientSearch onSelect={setSelected} inputRef={searchRef} disabled={submitting} />
            <NewPatientForm
              values={values}
              onChange={changeField}
              onBlur={(field) => setTouched((t) => ({ ...t, [field]: true }))}
              errors={shown}
              disabled={submitting}
            />
          </>
        )}

        <div>
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-brand-600 text-xs text-white">3</span>
            Reason for the visit
          </p>
          <input
            ref={reasonRef}
            aria-label="Reason for visit"
            placeholder="e.g. Fever and cough"
            maxLength={255}
            autoComplete="off"
            value={reason}
            disabled={submitting}
            onChange={(e) => {
              setReason(e.target.value);
              setReasonTouched(true);
              setServerErrors((er) => ({ ...er, reason: undefined }));
            }}
            aria-invalid={shown.reason ? 'true' : undefined}
            className={`w-full rounded-xl border bg-white px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-slate-50 ${shown.reason ? 'border-red-400' : 'border-slate-300'}`}
          />
          {shown.reason ? <p className="mt-1 text-xs text-red-600">{shown.reason}</p> : null}
        </div>

        <div>
          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full rounded-xl bg-brand-600 py-3 font-semibold text-white shadow-lift transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Registering…' : 'Register visit'}
          </button>
          {hint ? <p className="mt-2 text-center text-xs text-slate-500">{hint}</p> : null}
        </div>
      </form>

      <EditPatientModal open={editing} patient={selected} onClose={() => setEditing(false)} onSaved={setSelected} />
      <IdCardDialog
        open={Boolean(card)}
        onClose={closeCard}
        patient={card?.patient}
        queueNumber={card?.queueNumber}
        title="Visit registered"
      />
    </div>
  );
}
