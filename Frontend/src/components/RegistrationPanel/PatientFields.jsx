import { AGE_OR_BIRTH } from '../../lib/patient-form.js';
import { clinicToday } from '../../lib/clinic-date.js';

const INPUT = 'w-full rounded-xl border bg-white px-3 py-2.5 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-slate-50 disabled:text-slate-500';
const LABEL = 'mb-1 block text-xs font-medium text-slate-600';

// The five patient fields, shared by the new-patient form and the edit dialog.
// `errors` maps a field name to its message; the age-or-birth-date rule is reported on `age`.
export default function PatientFields({ values, onChange, onBlur, errors = {}, disabled = false, idPrefix = 'pf', nameRef, autoFocusName = false }) {
  const rule = errors.age === AGE_OR_BIRTH;
  const border = (field) => (errors[field] ? 'border-red-400' : 'border-slate-300');
  const bind = (field) => ({
    id: `${idPrefix}-${field}`,
    value: values[field],
    disabled,
    onChange: (e) => onChange(field, e.target.value),
    onBlur: () => onBlur?.(field),
    'aria-invalid': errors[field] ? 'true' : undefined,
    'aria-describedby': errors[field] ? `${idPrefix}-${field}-error` : undefined,
  });
  const error = (field) =>
    errors[field] && !(field === 'age' && rule) ? (
      <p id={`${idPrefix}-${field}-error`} className="mt-1 text-xs text-red-600">{errors[field]}</p>
    ) : null;

  return (
    <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
      <div className="min-[400px]:col-span-2">
        <label className={LABEL} htmlFor={`${idPrefix}-full_name`}>
          Full name <span className="text-red-600">*</span>
        </label>
        <input
          {...bind('full_name')}
          ref={nameRef}
          data-autofocus={autoFocusName ? '' : undefined}
          autoComplete="off"
          placeholder="e.g. Tigist Haile"
          className={`${INPUT} ${border('full_name')}`}
        />
        {error('full_name')}
      </div>

      <div>
        <label className={LABEL} htmlFor={`${idPrefix}-age`}>Age (years)</label>
        <input
          {...bind('age')}
          type="number"
          inputMode="numeric"
          min="0"
          max="120"
          placeholder="e.g. 40"
          aria-invalid={errors.age ? 'true' : undefined}
          aria-describedby={`${idPrefix}-agehint`}
          className={`${INPUT} ${border('age')}`}
        />
        {error('age')}
      </div>
      <div>
        <label className={LABEL} htmlFor={`${idPrefix}-birth_date`}>
          Birth date <span className="text-slate-400">(optional)</span>
        </label>
        <input
          {...bind('birth_date')}
          type="date"
          min="1900-01-01"
          max={clinicToday()}
          aria-invalid={errors.birth_date || rule ? 'true' : undefined}
          className={`${INPUT} ${rule ? 'border-red-400' : border('birth_date')}`}
        />
        {error('birth_date')}
      </div>
      <p
        id={`${idPrefix}-agehint`}
        role={rule ? 'alert' : undefined}
        className={`min-[400px]:col-span-2 -mt-1 text-xs ${rule ? 'font-medium text-red-600' : 'text-slate-500'}`}
      >
        {rule ? AGE_OR_BIRTH : 'Enter an age or a birth date. One of the two is required.'}
      </p>

      <div>
        <label className={LABEL} htmlFor={`${idPrefix}-phone`}>Phone</label>
        <input {...bind('phone')} type="tel" autoComplete="off" placeholder="09…" className={`${INPUT} ${border('phone')}`} />
        {error('phone')}
      </div>
      <div>
        <label className={LABEL} htmlFor={`${idPrefix}-sex`}>Sex</label>
        <select {...bind('sex')} className={`${INPUT} ${border('sex')}`}>
          <option value="">—</option>
          <option value="female">Female</option>
          <option value="male">Male</option>
        </select>
        {error('sex')}
      </div>
    </div>
  );
}
