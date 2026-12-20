import { pool, withTransaction } from '../../../../db/config.js';
import { BadRequestError, NotFoundError } from '../../../utils/errors/index.js';
import { parsePatientNumber } from '../../../utils/patient-number.js';
import { toPatient } from '../../../utils/mappers.js';
import { normalizePhone } from '../../../utils/phone.js';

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

const blankToNull = (value) => (value === undefined || value === null || value === '' ? null : value);
const PATIENT_COLUMNS = 'id, full_name, phone, birth_date, age, sex, created_at';

// Age is stored exactly as entered. It is never recalculated from the birth date.
export async function createPatientService(input) {
  const phone = blankToNull(input.phone) === null ? null : normalizePhone(input.phone) || null;
  const [result] = await pool.query(
    'INSERT INTO patients (full_name, phone, birth_date, age, sex) VALUES (?, ?, ?, ?, ?)',
    [input.full_name, phone, blankToNull(input.birth_date), blankToNull(input.age), blankToNull(input.sex)],
  );
  const [rows] = await pool.query(
    'SELECT id, full_name, phone, birth_date, age, sex, created_at FROM patients WHERE id = ?',
    [result.insertId],
  );
  return toPatient(rows[0]);
}

// Columns an edit may change. UPDATE is built from this fixed list, never from request keys.
const EDITABLE = ['full_name', 'phone', 'birth_date', 'age', 'sex'];

function cleanValue(column, value) {
  if (column === 'phone') return blankToNull(value) === null ? null : normalizePhone(value) || null;
  return blankToNull(value);
}

// Changes only the fields present in `changes`. The patient must still have an age or a birth date.
export async function editPatientService(id, changes) {
  const columns = EDITABLE.filter((column) => Object.hasOwn(changes, column));
  if (columns.length === 0) throw new BadRequestError('Nothing to update.');

  return withTransaction(async (conn) => {
    const [found] = await conn.query(`SELECT ${PATIENT_COLUMNS} FROM patients WHERE id = ? FOR UPDATE`, [id]);
    if (found.length === 0) throw new NotFoundError('Patient not found.');

    const values = Object.fromEntries(columns.map((column) => [column, cleanValue(column, changes[column])]));
    const merged = { ...found[0], ...values };
    if (merged.age === null && merged.birth_date === null) {
      throw new BadRequestError('Validation failed.', [{ field: 'age', message: 'Enter an age or a birth date.' }]);
    }

    const assignments = columns.map((column) => `${column} = ?`).join(', ');
    await conn.query(`UPDATE patients SET ${assignments} WHERE id = ?`, [...columns.map((c) => values[c]), id]);
    const [rows] = await conn.query(`SELECT ${PATIENT_COLUMNS} FROM patients WHERE id = ?`, [id]);
    return toPatient(rows[0]);
  });
}
