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

// Runs a transaction and repeats it if MariaDB reports a deadlock. A deadlock rolls everything back,
// so nothing was changed and it is safe to try again.
async function withDeadlockRetry(work) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await withTransaction(work);
    } catch (err) {
      if (err.code !== 'ER_LOCK_DEADLOCK' || attempt >= DEADLOCK_ATTEMPTS) throw err;
      await sleep(10 * attempt + Math.floor(Math.random() * 30));
    }
  }
}

const hasActivePatient = (rows, exceptId = null) =>
  rows.some((r) => r.id !== exceptId && (r.status === 'called' || r.status === 'in_consultation'));

const ACTIVE_CONFLICT = 'Another patient is already called or in consultation.';

// Calls the waiting visit with the lowest queue number. Skipped and cancelled visits are never chosen.
export async function callNextService() {
  const today = todayInClinicTz();
  return withDeadlockRetry(async (conn) => {
    const rows = await lockTodayVisits(conn, today);
    if (hasActivePatient(rows)) throw new ConflictError(ACTIVE_CONFLICT);
    const next = rows.find((r) => r.status === 'waiting');
    if (!next) throw new NotFoundError('No patients are waiting.');
    await conn.query(
      "UPDATE visits SET status = 'called', called_at = UTC_TIMESTAMP(), notified_at = NULL WHERE id = ?",
      [next.id],
    );
    return getVisitSummary(conn, next.id);
  });
}

// The only state changes a doctor can make (SRS section 2). `set` is trusted SQL from this table;
// nothing from the request is ever put into the UPDATE.
const TRANSITIONS = {
  start: { from: ['called'], to: 'in_consultation', set: 'started_at = UTC_TIMESTAMP()' },
  complete: { from: ['in_consultation'], to: 'completed', set: 'completed_at = UTC_TIMESTAMP()' },
  skip: { from: ['called'], to: 'skipped', set: null },
  recall: { from: ['called', 'skipped'], to: 'called', set: 'called_at = UTC_TIMESTAMP(), notified_at = NULL' },
};

export const STATE_ACTIONS = Object.keys(TRANSITIONS);

// Completing never checks notes, prescriptions, labs or payments (FR-22): payment does not gate the queue.
export async function changeStateService(action, id) {
  if (!Object.hasOwn(TRANSITIONS, action)) throw new Error(`Unknown action: ${action}`);
  const { from, to, set } = TRANSITIONS[action];
  const today = todayInClinicTz();

  return withDeadlockRetry(async (conn) => {
    const rows = await lockTodayVisits(conn, today);
    const row = rows.find((r) => r.id === id);

    if (!row) {
      const [exists] = await conn.query('SELECT id FROM visits WHERE id = ?', [id]);
      if (exists.length === 0) throw new NotFoundError('Visit not found.');
      throw new ConflictError('This visit is from an earlier day.');
    }
    if (!from.includes(row.status)) {
      throw new ConflictError(`Cannot ${action} a visit that is ${row.status.replace(/_/g, ' ')}.`);
    }
    if (action === 'recall' && row.status === 'skipped' && hasActivePatient(rows, id)) {
      throw new ConflictError(ACTIVE_CONFLICT);
    }

    await conn.query(`UPDATE visits SET status = ?${set ? `, ${set}` : ''} WHERE id = ?`, [to, id]);
    return getVisitSummary(conn, id);
  });
}

// Reception can cancel a visit only while it is waiting. The row is locked, so a cancel and a Call Next
// arriving together cannot both succeed: whichever commits first wins and the other sees the new status.
// The cancelled visit keeps its queue number.
export async function cancelVisitService(id) {
  return withDeadlockRetry(async (conn) => {
    const [rows] = await conn.query('SELECT status FROM visits WHERE id = ? FOR UPDATE', [id]);
    if (rows.length === 0) throw new NotFoundError('Visit not found.');
    if (rows[0].status !== 'waiting') throw new ConflictError('Only a waiting visit can be cancelled.');
    await conn.query("UPDATE visits SET status = 'cancelled' WHERE id = ?", [id]);
    return getVisitSummary(conn, id);
  });
}

// Reception confirms it told the patient to go in. `notified_at` is set once; a repeat request changes
// nothing, so a double click is harmless. A recall (T-17) clears it, so reception can notify again.
// Returns { visit, changed } so the controller emits visit:notified only the first time.
export async function markNotifiedService(id) {
  return withDeadlockRetry(async (conn) => {
    const [rows] = await conn.query('SELECT status, notified_at FROM visits WHERE id = ? FOR UPDATE', [id]);
    if (rows.length === 0) throw new NotFoundError('Visit not found.');
    if (rows[0].status !== 'called') throw new ConflictError('This patient is not being called.');

    if (rows[0].notified_at) return { visit: await getVisitSummary(conn, id), changed: false };

    await conn.query('UPDATE visits SET notified_at = UTC_TIMESTAMP() WHERE id = ?', [id]);
    return { visit: await getVisitSummary(conn, id), changed: true };
  });
}
