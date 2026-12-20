import { useRef, useState } from 'react';
import Modal from '../Modal/Modal.jsx';
import PatientFields from './PatientFields.jsx';
import { useToast } from '../Toast/ToastProvider.jsx';
import { updatePatient } from '../../services/patients/patients.service.js';
import { changesFor, errorsFromServer, validatePatient, valuesFromPatient } from '../../lib/patient-form.js';

function EditForm({ patient, onSaved, onClose }) {
  const toast = useToast();
  const [values, setValues] = useState(() => valuesFromPatient(patient));
  const [serverErrors, setServerErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const nameRef = useRef(null);

  const clientErrors = validatePatient(values);
  const changes = changesFor(patient, values);
  const canSave = Object.keys(clientErrors).length === 0 && Object.keys(changes).length > 0 && !saving;
  const errors = { ...serverErrors, ...clientErrors };

  function change(field, value) {
    setValues((v) => ({ ...v, [field]: value }));
    setServerErrors((e) => ({ ...e, [field]: undefined }));
  }

  async function save(e) {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    try {
      // Only the fields that changed are sent.
      const updated = await updatePatient(patient.id, changes);
      toast.show('Patient updated.');
      onSaved(updated);
      onClose();
    } catch (err) {
      setServerErrors(errorsFromServer(err));
      toast.show(err.message || 'Could not update the patient.', 'error');
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} noValidate>
      <p className="mb-3 text-sm text-slate-500">{patient.patient_number} · the patient number never changes.</p>
      <PatientFields values={values} onChange={change} errors={errors} disabled={saving} idPrefix="edit" nameRef={nameRef} autoFocusName />
      <div className="mt-5 flex gap-3">
        <button type="button" onClick={onClose} className="flex-1 rounded-xl border border-slate-300 py-2.5 font-semibold hover:bg-slate-50">
          Cancel
        </button>
        <button
          type="submit"
          disabled={!canSave}
          className="flex-1 rounded-xl bg-brand-600 py-2.5 font-semibold text-white shadow-lift hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </form>
  );
}

// FR-09: reception can correct a patient's name, phone, age, birth date and sex.
export default function EditPatientModal({ open, patient, onClose, onSaved }) {
  return (
    <Modal open={open && Boolean(patient)} onClose={onClose} title="Edit patient details">
      {patient ? <EditForm patient={patient} onSaved={onSaved} onClose={onClose} /> : null}
    </Modal>
  );
}
