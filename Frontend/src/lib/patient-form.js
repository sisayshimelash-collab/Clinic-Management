import { clinicToday } from './clinic-date.js';

export const EMPTY_PATIENT = { full_name: '', age: '', birth_date: '', phone: '', sex: '' };
export const AGE_OR_BIRTH = 'Enter an age or a birth date.';

const blank = (value) => value === undefined || value === null || String(value).trim() === '';
const squeezePhone = (phone) => String(phone ?? '').replace(/[\s-]/g, '');

// The same rules the server checks (T-11), so mistakes are shown before anything is sent.
// Returns { field: message } and an empty object when everything is fine.
export function validatePatient(values) {
  const errors = {};
  const name = String(values.full_name ?? '').trim();
  if (name === '') errors.full_name = 'Enter the patient name.';
  else if (name.length < 2 || name.length > 120) errors.full_name = 'Enter 2 to 120 characters.';

  if (!blank(values.age)) {
    const age = String(values.age).trim();
    if (!/^\d{1,3}$/.test(age) || Number(age) > 120) errors.age = 'Age must be a whole number from 0 to 120.';
  }

  if (!blank(values.birth_date)) {
    const date = String(values.birth_date).trim();
    const real = /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`));
    if (!real) errors.birth_date = 'Birth date must be a real date.';
    else if (date < '1900-01-01' || date > clinicToday()) errors.birth_date = 'Birth date must be between 1900-01-01 and today.';
  }

  if (!blank(values.phone)) {
    const phone = String(values.phone).trim();
    if (!/^[0-9+\-\s]{7,20}$/.test(phone) || !/^\+?\d{7,15}$/.test(squeezePhone(phone))) {
      errors.phone = 'Enter a valid phone number.';
    }
  }

  if (!blank(values.sex) && !['female', 'male'].includes(values.sex)) errors.sex = 'Choose female or male.';

  if (blank(values.age) && blank(values.birth_date)) errors.age = AGE_OR_BIRTH;
  return errors;
}

// The body for POST /api/patients: blank optional fields are left out.
export function toCreatePayload(values) {
  const payload = { full_name: String(values.full_name).trim() };
  if (!blank(values.age)) payload.age = Number(String(values.age).trim());
  if (!blank(values.birth_date)) payload.birth_date = String(values.birth_date).trim();
  if (!blank(values.phone)) payload.phone = String(values.phone).trim();
  if (!blank(values.sex)) payload.sex = values.sex;
  return payload;
}

// The form values for an existing patient (inputs always hold strings).
export function valuesFromPatient(patient) {
  return {
    full_name: patient.full_name ?? '',
    age: patient.age === null || patient.age === undefined ? '' : String(patient.age),
    birth_date: patient.birth_date ?? '',
    phone: patient.phone ?? '',
    sex: patient.sex ?? '',
  };
}

// Only what the user changed, for PATCH /api/patients/:id. A cleared field becomes null.
export function changesFor(patient, values) {
  const changes = {};
  const name = String(values.full_name).trim();
  if (name !== patient.full_name) changes.full_name = name;

  const age = blank(values.age) ? null : Number(String(values.age).trim());
  if (age !== (patient.age ?? null)) changes.age = age;

  const birth = blank(values.birth_date) ? null : String(values.birth_date).trim();
  if (birth !== (patient.birth_date ?? null)) changes.birth_date = birth;

  const phone = blank(values.phone) ? null : String(values.phone).trim();
  if ((phone === null ? null : squeezePhone(phone)) !== (patient.phone ?? null)) changes.phone = phone;

  const sex = blank(values.sex) ? null : values.sex;
  if (sex !== (patient.sex ?? null)) changes.sex = sex;
  return changes;
}

// Server validation errors [{ field, message }] -> { field: message }.
export function errorsFromServer(err) {
  const map = {};
  for (const item of err?.errors ?? []) if (item?.field && !map[item.field]) map[item.field] = item.message;
  return map;
}
