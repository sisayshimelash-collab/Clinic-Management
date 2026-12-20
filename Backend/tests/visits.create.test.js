import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';

const BASE_ENV = {
  PORT: '5000', NODE_ENV: 'test', CLIENT_ORIGIN: 'http://localhost:5173', DB_HOST: 'localhost',
  DB_PORT: '3306', DB_USER: 'u', DB_PASSWORD: 'p', DB_NAME: 'd', JWT_SECRET: 'test-secret-clinic',
  JWT_EXPIRES_IN: '8h', BCRYPT_ROUNDS: '4', APP_TIMEZONE: 'Africa/Addis_Ababa',
  CLINIC_NAME: 'Wollo Shine Dermatology Center',
  CLINIC_ADDRESS: 'Dessie, near the bus station and Total gas station',
  CLINIC_PHONE: '0943202300',
};
vi.hoisted(() => {
  Object.assign(process.env, {
    PORT: '5000', NODE_ENV: 'test', CLIENT_ORIGIN: 'http://localhost:5173', DB_HOST: 'localhost',
    DB_PORT: '3306', DB_USER: 'u', DB_PASSWORD: 'p', DB_NAME: 'd', JWT_SECRET: 'test-secret-clinic',
    JWT_EXPIRES_IN: '8h', BCRYPT_ROUNDS: '4', APP_TIMEZONE: 'Africa/Addis_Ababa',
    CLINIC_NAME: 'Wollo Shine Dermatology Center',
    CLINIC_ADDRESS: 'Dessie, near the bus station and Total gas station',
    CLINIC_PHONE: '0943202300',
  });
});
const poolQuery = vi.hoisted(() => vi.fn());
const withTransaction = vi.hoisted(() => vi.fn());
const emitEvent = vi.hoisted(() => vi.fn());
vi.mock('../db/config.js', () => ({ pool: { query: poolQuery }, withTransaction }));
vi.mock('../src/realtime/socket.js', () => ({ emitEvent, initSocket: vi.fn() }));

async function load() {
  vi.resetModules();
  const { app } = await import('../index.js');
  const { signToken } = await import('../src/utils/token.js');
  const token = (role) => signToken({ id: role === 'doctor' ? 2 : 1, name: role, role });
  return { app, token };
}

const PATIENT = { id: 5, full_name: 'Mulu Alemu', phone: '0911223344', birth_date: null, age: 34, sex: 'female' };
let rows; // visits in the fake database
let log; // what happened, in order
let beforeInsert; // optional hook to make INSERT fail
let lock; // simulates the row lock taken by SELECT ... FOR UPDATE

function summaryRow(v) {
  return {
    id: v.id, visit_date: v.visit_date, queue_number: v.queue_number, reason: v.reason, status: v.status,
    registered_at: new Date('2026-12-18T07:52:10.000Z'), called_at: null, notified_at: null, started_at: null, completed_at: null,
    p_id: PATIENT.id, p_full_name: PATIENT.full_name, p_phone: PATIENT.phone, p_birth_date: PATIENT.birth_date, p_age: PATIENT.age, p_sex: PATIENT.sex,
  };
}

function makeConn() {
  return {
    query: async (sql, params) => {
      if (sql.includes('COALESCE(MAX(queue_number)')) {
        log.push(['select-next', sql]);
        const max = Math.max(0, ...rows.filter((r) => r.visit_date === params[0]).map((r) => r.queue_number));
        return [[{ next: max + 1 }]];
      }
      if (sql.includes('INSERT INTO visits')) {
        if (beforeInsert) await beforeInsert();
        const [patient_id, visit_date, queue_number, reason, registered_by] = params;
        if (rows.some((r) => r.visit_date === visit_date && r.queue_number === queue_number)) {
          throw Object.assign(new Error('Duplicate entry'), { code: 'ER_DUP_ENTRY' });
        }
        const visit = { id: rows.length + 100, patient_id, visit_date, queue_number, reason, status: 'waiting', registered_by };
        rows.push(visit);
        log.push(['insert', params]);
        return [{ insertId: visit.id }];
      }
      if (sql.includes('FROM visits v')) return [[summaryRow(rows.find((r) => r.id === params[0]))]];
      throw new Error(`unexpected SQL: ${sql}`);
    },
  };
}

beforeEach(() => {
  Object.assign(process.env, BASE_ENV);
  rows = [];
  log = [];
  beforeInsert = null;
  lock = Promise.resolve();
  poolQuery.mockReset();
  withTransaction.mockReset();
  emitEvent.mockReset();
  poolQuery.mockImplementation(async (sql, params) => (params[0] === PATIENT.id ? [[{ id: PATIENT.id }]] : [[]]));
  // The real withTransaction commits when fn resolves; this one logs that moment.
  withTransaction.mockImplementation(async (fn) => {
    const previous = lock;
    let release;
    lock = new Promise((resolve) => { release = resolve; });
    await previous; // another transaction holding the lock makes this one wait
    try {
      const result = await fn(makeConn());
      log.push(['commit']);
      return result;
    } finally {
      release();
    }
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function postVisit(body, role = 'reception') {
  const { app, token } = await load();
  return request(app).post('/api/visits').set('Authorization', `Bearer ${token(role)}`).send(body);
}

describe('POST /api/visits', () => {
  it('registers a visit and returns the visit summary', async () => {
    const res = await postVisit({ patient_id: 5, reason: '  Fever and cough ' });
    expect(res.status).toBe(201);
    expect(res.body.message).toBe('Visit registered.');
    expect(res.body.data.visit).toEqual({
      id: 100, visit_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), queue_number: 1, reason: 'Fever and cough',
      status: 'waiting', registered_at: '2026-12-18T07:52:10.000Z', called_at: null, notified_at: null,
      started_at: null, completed_at: null,
      patient: { id: 5, patient_number: 'P-000005', full_name: 'Mulu Alemu', phone: '0911223344', birth_date: null, age: 34, sex: 'female' },
    });
    expect(log.find(([k]) => k === 'insert')[1][4]).toBe(1); // registered_by is the logged-in user
  });

  it('numbers visits 1, 2, 3 within a day', async () => {
    const numbers = [];
    for (let i = 0; i < 3; i += 1) numbers.push((await postVisit({ patient_id: 5, reason: 'Check' })).body.data.visit.queue_number);
    expect(numbers).toEqual([1, 2, 3]);
  });

  it('does not free the number of a cancelled visit', async () => {
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Addis_Ababa' }).format(new Date());
    rows.push({ id: 1, visit_date: date, queue_number: 1, status: 'cancelled' }, { id: 2, visit_date: date, queue_number: 2, status: 'cancelled' });
    const res = await postVisit({ patient_id: 5, reason: 'Check' });
    expect(res.body.data.visit.queue_number).toBe(3);
    const nextSql = log.find(([k]) => k === 'select-next')[1];
    expect(nextSql).not.toMatch(/status/i); // every status counts
    expect(nextSql).toContain('FOR UPDATE');
  });

  it('restarts numbering on a new day', async () => {
    rows.push({ id: 1, visit_date: '2020-01-01', queue_number: 40, status: 'completed' });
    expect((await postVisit({ patient_id: 5, reason: 'Check' })).body.data.visit.queue_number).toBe(1);
  });

  it.each([
    ['21:30 UTC is 00:30 the next day in Addis Ababa', '2026-12-18T21:30:00Z', '2026-12-19'],
    ['20:59 UTC is still the same day', '2026-12-18T20:59:00Z', '2026-12-18'],
  ])('%s', async (_label, now, expectedDate) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(now));
    const res = await postVisit({ patient_id: 5, reason: 'Check' });
    expect(res.status).toBe(201);
    expect(res.body.data.visit.visit_date).toBe(expectedDate);
    expect(res.body.data.visit.queue_number).toBe(1);
  });

  it('gives 10 simultaneous requests 10 distinct, gapless numbers', async () => {
    const { app, token } = await load();
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) =>
      request(app).post('/api/visits').set('Authorization', `Bearer ${token('reception')}`).send({ patient_id: 5, reason: `Visit ${i}` })));
    expect(results.map((r) => r.status)).toEqual(Array(10).fill(201));
    const numbers = results.map((r) => r.body.data.visit.queue_number).sort((a, b) => a - b);
    expect(numbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('picks a fresh number again when two requests chose the same one', async () => {
    // No lock: both requests read the same MAX, so the unique key rejects the second INSERT.
    withTransaction.mockImplementation(async (fn) => fn(makeConn()));
    vi.spyOn(Math, 'random').mockReturnValue(0);
    beforeInsert = () => new Promise((resolve) => setTimeout(resolve, 20));
    const { app, token } = await load();
    const results = await Promise.all(Array.from({ length: 4 }, (_, i) =>
      request(app).post('/api/visits').set('Authorization', `Bearer ${token('reception')}`).send({ patient_id: 5, reason: `Visit ${i}` })));
    expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201]);
    expect(results.map((r) => r.body.data.visit.queue_number).sort()).toEqual([1, 2, 3, 4]);
  });

  it.each(['ER_DUP_ENTRY', 'ER_LOCK_DEADLOCK'])('retries after %s and then succeeds', async (code) => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    let failures = 2;
    beforeInsert = async () => { if (failures > 0) { failures -= 1; throw Object.assign(new Error('x'), { code }); } };
    const res = await postVisit({ patient_id: 5, reason: 'Check' });
    expect(res.status).toBe(201);
    expect(failures).toBe(0);
  });

  it('gives up with a generic 500 after 8 attempts', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    let attempts = 0;
    beforeInsert = async () => { attempts += 1; throw Object.assign(new Error('secret detail'), { code: 'ER_LOCK_DEADLOCK' }); };
    const res = await postVisit({ patient_id: 5, reason: 'Check' });
    expect(res.status).toBe(500);
    expect(attempts).toBe(8);
    expect(JSON.stringify(res.body)).not.toContain('secret detail');
    expect(emitEvent).not.toHaveBeenCalled();
  });

  it('does not retry other database errors', async () => {
    let attempts = 0;
    beforeInsert = async () => { attempts += 1; throw Object.assign(new Error('disk full'), { code: 'ER_DISK_FULL' }); };
    const res = await postVisit({ patient_id: 5, reason: 'Check' });
    expect(res.status).toBe(500);
    expect(attempts).toBe(1);
  });

  it('returns 404 when the patient does not exist', async () => {
    const res = await postVisit({ patient_id: 999, reason: 'Check' });
    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Patient not found.');
    expect(withTransaction).not.toHaveBeenCalled();
    expect(emitEvent).not.toHaveBeenCalled();
  });

  it('returns 404 if the patient disappears before the insert (foreign key)', async () => {
    beforeInsert = async () => { throw Object.assign(new Error('fk'), { code: 'ER_NO_REFERENCED_ROW_2' }); };
    const res = await postVisit({ patient_id: 5, reason: 'Check' });
    expect(res.status).toBe(404);
  });

  it.each([
    [{ patient_id: 5, reason: 'x' }, 'reason'], [{ patient_id: 5, reason: ' x ' }, 'reason'], [{ patient_id: 5 }, 'reason'],
    [{ patient_id: 5, reason: 'x'.repeat(256) }, 'reason'], [{ patient_id: 5, reason: 42 }, 'reason'], [{ patient_id: 5, reason: [] }, 'reason'],
    [{ reason: 'Check' }, 'patient_id'], [{ patient_id: 0, reason: 'Check' }, 'patient_id'], [{ patient_id: -3, reason: 'Check' }, 'patient_id'],
    [{ patient_id: 'abc', reason: 'Check' }, 'patient_id'], [{ patient_id: 1.5, reason: 'Check' }, 'patient_id'], [{ patient_id: {}, reason: 'Check' }, 'patient_id'],
  ])('rejects %j on field %s', async (body, field) => {
    const res = await postVisit(body);
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.field)).toContain(field);
    expect(poolQuery).not.toHaveBeenCalled();
    expect(withTransaction).not.toHaveBeenCalled();
  });

  it('accepts a patient_id sent as a numeric string', async () => {
    expect((await postVisit({ patient_id: '5', reason: 'Check' })).status).toBe(201);
  });

  it('returns 403 for a doctor token and 401 without a token', async () => {
    const forbidden = await postVisit({ patient_id: 5, reason: 'Check' }, 'doctor');
    expect(forbidden.status).toBe(403);
    const { app } = await load();
    expect((await request(app).post('/api/visits').send({ patient_id: 5, reason: 'Check' })).status).toBe(401);
    expect(emitEvent).not.toHaveBeenCalled();
  });

  it('emits visit:created with the same visit, only after the commit', async () => {
    const order = [];
    emitEvent.mockImplementation(() => order.push('emit'));
    withTransaction.mockImplementation(async (fn) => {
      const result = await fn(makeConn());
      order.push('commit');
      return result;
    });
    const res = await postVisit({ patient_id: 5, reason: 'Check' });
    expect(order).toEqual(['commit', 'emit']);
    expect(emitEvent).toHaveBeenCalledWith('visit:created', { visit: res.body.data.visit });
  });

  it('puts no medical data in the response or the event', async () => {
    const res = await postVisit({ patient_id: 5, reason: 'Check' });
    const text = JSON.stringify([res.body, emitEvent.mock.calls]);
    expect(text).not.toMatch(/diagnos|prescription|allerg|notes|symptoms|findings|lab_|attachment|payment|rx_/i);
    expect(Object.keys(res.body.data.visit.patient).sort()).toEqual(['age', 'birth_date', 'full_name', 'id', 'patient_number', 'phone', 'sex']);
  });
});
