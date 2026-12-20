import { pool } from '../../../../db/config.js';
import { NotFoundError } from '../../../utils/errors/index.js';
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
