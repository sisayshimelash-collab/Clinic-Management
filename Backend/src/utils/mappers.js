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

const iso = (value) => (value instanceof Date ? value.toISOString() : value ?? null);

// Turns a row from VISIT_SUMMARY_SQL into the JSON used by every visit endpoint and socket event.
// It never includes medical data: no notes, prescriptions, labs, files, allergies or payments.
export function toVisitSummary(row) {
  return {
    id: row.id,
    visit_date: row.visit_date,
    queue_number: row.queue_number,
    reason: row.reason,
    status: row.status,
    registered_at: iso(row.registered_at),
    called_at: iso(row.called_at),
    notified_at: iso(row.notified_at),
    started_at: iso(row.started_at),
    completed_at: iso(row.completed_at),
    patient: {
      id: row.p_id,
      patient_number: formatPatientNumber(row.p_id),
      full_name: row.p_full_name,
      phone: row.p_phone,
      birth_date: row.p_birth_date,
      age: row.p_age,
      sex: row.p_sex,
    },
  };
}

// One past visit in a patient's history. Reception gets the date and the reason only; the doctor also
// gets a summary of what was recorded at that visit.
export function toHistoryVisit(row, role) {
  const visit = { id: row.id, visit_date: row.visit_date, reason: row.reason };
  if (role !== 'doctor') return visit;
  return {
    ...visit,
    queue_number: row.queue_number,
    status: row.status,
    records: {
      has_notes: Boolean(Number(row.has_notes)),
      notes_excerpt: row.notes_excerpt ?? null,
      medicine_count: Number(row.medicine_count),
      lab_result_count: Number(row.lab_result_count),
      attachment_count: Number(row.attachment_count),
    },
  };
}
