import { pool, withTransaction } from '../../../../db/config.js';
import { ConflictError, NotFoundError } from '../../../utils/errors/index.js';
import { todayInClinicTz } from '../../../utils/clinic-date.js';
import { toVisitSummary } from '../../../utils/mappers.js';

// The SELECT list and join shared by every visit query. Other visit tasks append WHERE / ORDER BY.
// Explicit columns (not v.*) keep fields such as rx_sent_at out of the summary.
export const VISIT_SUMMARY_SQL = `
  SELECT v.id, v.visit_date, v.queue_number, v.reason, v.status,
         v.registered_at, v.called_at, v.notified_at, v.started_at, v.completed_at,
         p.id AS p_id, p.full_name AS p_full_name, p.phone AS p_phone,
         p.birth_date AS p_birth_date, p.age AS p_age, p.sex AS p_sex
    FROM visits v
    JOIN patients p ON p.id = v.patient_id`;

export async function getVisitSummary(conn, id) {
  const [rows] = await conn.query(`${VISIT_SUMMARY_SQL} WHERE v.id = ?`, [id]);
  return rows.length === 0 ? null : toVisitSummary(rows[0]);
}

// Measured on MariaDB: 3 attempts handled 10 simultaneous requests but not 30; 8 attempts with a growing delay do.
const MAX_ATTEMPTS = 8;
const RETRYABLE = ['ER_DUP_ENTRY', 'ER_LOCK_DEADLOCK'];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Registers a visit for today with the next queue number. Numbers are never reused, even after a cancel.
// The unique key (visit_date, queue_number) is the final guard: if two requests pick the same number,
// one gets ER_DUP_ENTRY (or a deadlock) and tries again with a fresh number.
export async function createVisitService({ patient_id, reason }, user) {
  const [patients] = await pool.query('SELECT id FROM patients WHERE id = ?', [patient_id]);
  if (patients.length === 0) throw new NotFoundError('Patient not found.');

  const today = todayInClinicTz();

  for (let attempt = 1; ; attempt += 1) {
    try {
      return await withTransaction(async (conn) => {
        const [[{ next }]] = await conn.query(
          'SELECT COALESCE(MAX(queue_number), 0) + 1 AS next FROM visits WHERE visit_date = ? FOR UPDATE',
          [today],
        );
        const [result] = await conn.query(
          `INSERT INTO visits (patient_id, visit_date, queue_number, reason, status, registered_by)
           VALUES (?, ?, ?, ?, 'waiting', ?)`,
          [patient_id, today, next, reason, user.id],
        );
        return getVisitSummary(conn, result.insertId);
      });
    } catch (err) {
      if (err.code === 'ER_NO_REFERENCED_ROW_2') throw new NotFoundError('Patient not found.');
      if (!RETRYABLE.includes(err.code) || attempt >= MAX_ATTEMPTS) throw err;
      await sleep(10 * attempt + Math.floor(Math.random() * 40 * attempt));
    }
  }
}

// Every visit of today (clinic time zone), all statuses, in queue order.
// Screens call this after a refresh or reconnect to rebuild themselves.
export async function getTodayQueueService() {
  const today = todayInClinicTz();
  const [rows] = await pool.query(`${VISIT_SUMMARY_SQL} WHERE v.visit_date = ? ORDER BY v.queue_number ASC`, [today]);
  return { date: today, visits: rows.map(toVisitSummary) };
}

// Locks every visit of the day until the transaction ends, so simultaneous requests (Call Next, and the
// state changes of T-17) queue up behind each other instead of acting on stale data (NFR-03).
export async function lockTodayVisits(conn, today) {
  const [rows] = await conn.query(
    'SELECT id, status, queue_number FROM visits WHERE visit_date = ? ORDER BY queue_number FOR UPDATE',
    [today],
  );
  return rows;
}

const DEADLOCK_ATTEMPTS = 3;

// Calls the waiting visit with the lowest queue number. Skipped and cancelled visits are never chosen.
export async function callNextService() {
  const today = todayInClinicTz();

  for (let attempt = 1; ; attempt += 1) {
    try {
      return await withTransaction(async (conn) => {
        const rows = await lockTodayVisits(conn, today);
        if (rows.some((r) => r.status === 'called' || r.status === 'in_consultation')) {
          throw new ConflictError('Another patient is already called or in consultation.');
        }
        const next = rows.find((r) => r.status === 'waiting');
        if (!next) throw new NotFoundError('No patients are waiting.');
        await conn.query(
          "UPDATE visits SET status = 'called', called_at = UTC_TIMESTAMP(), notified_at = NULL WHERE id = ?",
          [next.id],
        );
        return getVisitSummary(conn, next.id);
      });
    } catch (err) {
      // A deadlock rolls the transaction back; nothing was changed, so it is safe to try again.
      if (err.code !== 'ER_LOCK_DEADLOCK' || attempt >= DEADLOCK_ATTEMPTS) throw err;
      await sleep(10 * attempt + Math.floor(Math.random() * 30));
    }
  }
}
