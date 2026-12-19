import { pool } from '../../../../db/config.js';
import { parsePatientNumber } from '../../../utils/patient-number.js';
import { toPatient } from '../../../utils/mappers.js';

const SEARCH_LIMIT = 20;

function escapeLike(text) {
  return text.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

// Returns up to 20 patients, best match first. Medical data is never selected.
export async function searchPatientsService(search) {
  const pattern = `%${escapeLike(search)}%`;
  // 0 matches no row, so a text that is not a patient number never matches by id.
  const id = parsePatientNumber(search) ?? 0;
  const [rows] = await pool.query(
    `SELECT id, full_name, phone, birth_date, age, sex, created_at
       FROM patients
      WHERE full_name LIKE ? OR phone LIKE ? OR id = ?
      ORDER BY (id = ?) DESC, full_name ASC
      LIMIT ${SEARCH_LIMIT}`,
    [pattern, pattern, id, id],
  );
  return rows.map(toPatient);
}
