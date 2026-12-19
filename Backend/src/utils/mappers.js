import { formatPatientNumber } from './patient-number.js';

// The only place a patient row becomes JSON. It never includes medical data.
export function toPatient(row) {
  return {
    id: row.id,
    patient_number: formatPatientNumber(row.id),
    full_name: row.full_name,
    phone: row.phone,
    birth_date: row.birth_date,
    age: row.age,
    sex: row.sex,
    created_at: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  };
}
