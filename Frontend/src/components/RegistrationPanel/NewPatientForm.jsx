import PatientFields from './PatientFields.jsx';

// Step 2: add a new patient. The panel owns the values and the errors; this only draws the step.
export default function NewPatientForm({ values, onChange, onBlur, errors, disabled }) {
  return (
    <div>
      <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <span className="grid h-6 w-6 place-items-center rounded-full bg-brand-600 text-xs text-white">2</span>
        Or add a new patient
      </p>
      <PatientFields values={values} onChange={onChange} onBlur={onBlur} errors={errors} disabled={disabled} idPrefix="new" />
    </div>
  );
}
