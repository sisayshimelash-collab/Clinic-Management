import { pool, withTransaction } from '../../../../db/config.js';
import { ConflictError, NotFoundError } from '../../../utils/errors/index.js';
import { parseList, serializeList } from '../../../utils/medical.js';

const iso = (value) => (value instanceof Date ? value.toISOString() : value ?? null);

function toMedicalInfo(patientId, row) {
  return {
    patient_id: patientId,
    blood_type: row?.blood_type ?? null,
    allergies: parseList(row?.allergies),
    chronic_conditions: parseList(row?.chronic_conditions),
    updated_at: iso(row?.updated_at),
  };
}

async function assertPatientExists(patientId) {
  const [found] = await pool.query('SELECT id FROM patients WHERE id = ?', [patientId]);
  if (found.length === 0) throw new NotFoundError('Patient not found.');
}

async function readRow(patientId) {
  const [rows] = await pool.query(
    'SELECT blood_type, allergies, chronic_conditions, updated_at FROM patient_medical_info WHERE patient_id = ?',
    [patientId],
  );
  return rows[0];
}

// A patient with no record yet has blank medical info, which is not an error.
export async function getMedicalInfoService(patientId) {
  await assertPatientExists(patientId);
  return toMedicalInfo(patientId, await readRow(patientId));
}

// Replaces all three fields. updated_by comes from the signed-in doctor, never from the request body.
export async function saveMedicalInfoService(patientId, { blood_type, allergies, chronic_conditions }, doctorId) {
  await assertPatientExists(patientId);
  await pool.query(
    `INSERT INTO patient_medical_info (patient_id, blood_type, allergies, chronic_conditions, updated_by)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE blood_type = VALUES(blood_type), allergies = VALUES(allergies),
       chronic_conditions = VALUES(chronic_conditions), updated_by = VALUES(updated_by),
       updated_at = CURRENT_TIMESTAMP`,
    [patientId, blood_type, serializeList(allergies), serializeList(chronic_conditions), doctorId],
  );
  return toMedicalInfo(patientId, await readRow(patientId));
}

// ---- Visit notes (T-27) ----

function toVisitNotes(visitId, row) {
  return {
    visit_id: visitId,
    symptoms: row?.symptoms ?? '',
    findings: row?.findings ?? '',
    advice: row?.advice ?? '',
    updated_at: iso(row?.updated_at),
  };
}

const NOTES_SQL = 'SELECT symptoms, findings, advice, updated_at FROM visit_notes WHERE visit_id = ?';

// A visit with no notes yet returns blank texts, not 404. Cancelled visits stay readable.
export async function getVisitNotesService(visitId) {
  const [found] = await pool.query('SELECT id FROM visits WHERE id = ?', [visitId]);
  if (found.length === 0) throw new NotFoundError('Visit not found.');
  const [rows] = await pool.query(NOTES_SQL, [visitId]);
  return toVisitNotes(visitId, rows[0]);
}

// The row lock stops notes being saved while the visit is being skipped or cancelled.
export async function saveVisitNotesService(visitId, { symptoms, findings, advice }, doctorId) {
  return withTransaction(async (conn) => {
    const [visits] = await conn.query('SELECT status FROM visits WHERE id = ? FOR UPDATE', [visitId]);
    if (visits.length === 0) throw new NotFoundError('Visit not found.');
    if (visits[0].status !== 'in_consultation' && visits[0].status !== 'completed') {
      throw new ConflictError('Notes can be written once the consultation has started.');
    }
    await conn.query(
      `INSERT INTO visit_notes (visit_id, symptoms, findings, advice, doctor_id)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE symptoms = VALUES(symptoms), findings = VALUES(findings),
         advice = VALUES(advice), doctor_id = VALUES(doctor_id), updated_at = CURRENT_TIMESTAMP`,
      [visitId, symptoms, findings, advice, doctorId],
    );
    const [rows] = await conn.query(NOTES_SQL, [visitId]);
    return toVisitNotes(visitId, rows[0]);
  });
}
