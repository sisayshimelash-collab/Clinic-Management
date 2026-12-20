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

let visits; // today's visits in the fake database
let log;
let lock;
let failUpdateWith; // makes the UPDATE throw (to test deadlock retries)

const summary = (v) => ({
  id: v.id, visit_date: '2026-12-18', queue_number: v.queue_number, reason: 'Fever', status: v.status,
  registered_at: new Date('2026-12-18T07:52:10.000Z'), called_at: v.called_at ?? null, notified_at: v.notified_at ?? null,
  started_at: null, completed_at: null,
  p_id: 231, p_full_name: 'Mulu Alemu', p_phone: '0911223344', p_birth_date: null, p_age: 34, p_sex: 'female',
});

function makeConn() {
  return {
    query: async (sql, params) => {
      log.push(sql.trim().split(/\s+/).slice(0, 3).join(' '));
      if (sql.includes('FOR UPDATE')) {
        return [visits.map(({ id, status, queue_number }) => ({ id, status, queue_number })).sort((a, b) => a.queue_number - b.queue_number)];
      }
      if (sql.startsWith('UPDATE visits SET status')) {
        if (failUpdateWith) { const code = failUpdateWith(); if (code) throw Object.assign(new Error('x'), { code }); }
        expect(sql).toContain("status = 'called'");
        expect(sql).toContain('called_at = UTC_TIMESTAMP()');
        expect(sql).toContain('notified_at = NULL');
        const v = visits.find((x) => x.id === params[0]);
        v.status = 'called';
        v.called_at = new Date('2026-12-18T08:10:00.000Z');
        v.notified_at = null;
        return [{ affectedRows: 1 }];
      }
      if (sql.includes('FROM visits v')) return [[summary(visits.find((x) => x.id === params[0]))]];
      throw new Error(`unexpected SQL: ${sql}`);
    },
  };
}

const make = (...statuses) => statuses.map((status, i) => ({ id: 50 + i, queue_number: i + 1, status }));

beforeEach(() => {
  Object.assign(process.env, BASE_ENV);
  visits = make('waiting', 'waiting', 'waiting');
  log = [];
  lock = Promise.resolve();
  failUpdateWith = null;
  poolQuery.mockReset();
  emitEvent.mockReset();
  withTransaction.mockReset();
  // The lock makes a second transaction wait until the first one ends, like SELECT ... FOR UPDATE.
  withTransaction.mockImplementation(async (fn) => {
    const previous = lock;
    let release;
    lock = new Promise((resolve) => { release = resolve; });
    await previous;
    try {
      const result = await fn(makeConn());
      log.push('commit');
      return result;
    } finally {
      release();
    }
  });
});

afterEach(() => vi.restoreAllMocks());

async function callNext(role = 'doctor') {
  const { app, token } = await load();
  return request(app).post('/api/visits/call-next').set('Authorization', `Bearer ${token(role)}`);
}

describe('POST /api/visits/call-next', () => {
  it('calls the lowest waiting number and sets called_at', async () => {
    const res = await callNext();
    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Patient called.');
    expect(res.body.data.visit).toMatchObject({
      id: 50, queue_number: 1, status: 'called', called_at: '2026-12-18T08:10:00.000Z', notified_at: null,
      patient: { patient_number: 'P-000231', full_name: 'Mulu Alemu' },
    });
  });

  it('locks all of today\'s visits first', async () => {
    await callNext();
    expect(log[0]).toBe('SELECT id, status,');
    expect(log).toContain('commit');
  });

  it('returns 409 on the second call while the first patient is still called', async () => {
    expect((await callNext()).status).toBe(200);
    const second = await callNext();
    expect(second.status).toBe(409);
    expect(second.body.message).toBe('Another patient is already called or in consultation.');
    expect(visits.filter((v) => v.status === 'called')).toHaveLength(1);
  });

  it('returns 409 while a patient is in consultation', async () => {
    visits = make('in_consultation', 'waiting');
    expect((await callNext()).status).toBe(409);
  });

  it.each(['completed', 'skipped', 'cancelled'])('calls number 2 once number 1 is %s', async (status) => {
    visits = make(status, 'waiting', 'waiting');
    const res = await callNext();
    expect(res.status).toBe(200);
    expect(res.body.data.visit.queue_number).toBe(2);
  });

  it('never picks skipped or cancelled visits', async () => {
    visits = make('skipped', 'cancelled', 'completed');
    const res = await callNext();
    expect(res.status).toBe(404);
    expect(res.body.message).toBe('No patients are waiting.');
    expect(emitEvent).not.toHaveBeenCalled();
  });

  it('returns 404 on an empty day', async () => {
    visits = [];
    const res = await callNext();
    expect(res.status).toBe(404);
    expect(res.body.message).toBe('No patients are waiting.');
  });

  it('picks the lowest number even when rows come back in another order', async () => {
    visits = [{ id: 9, queue_number: 7, status: 'waiting' }, { id: 4, queue_number: 3, status: 'waiting' }];
    expect((await callNext()).body.data.visit.queue_number).toBe(3);
  });

  it('with two simultaneous calls, exactly one succeeds and one gets 409', async () => {
    const { app, token } = await load();
    const results = await Promise.all([1, 2].map(() => request(app).post('/api/visits/call-next').set('Authorization', `Bearer ${token('doctor')}`)));
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(visits.filter((v) => v.status === 'called')).toHaveLength(1);
    expect(emitEvent).toHaveBeenCalledTimes(1);
  });

  it('with ten rapid double-clicks, never leaves two visits called', async () => {
    visits = make(...Array(12).fill('waiting'));
    const { app, token } = await load();
    const results = await Promise.all(Array.from({ length: 10 }, () => request(app).post('/api/visits/call-next').set('Authorization', `Bearer ${token('doctor')}`)));
    const codes = results.map((r) => r.status);
    expect(codes.filter((c) => c === 200)).toHaveLength(1);
    expect(codes.filter((c) => c === 409)).toHaveLength(9);
    expect(visits.filter((v) => v.status === 'called')).toHaveLength(1);
  });

  it('emits visit:called with the visit, only after the commit, and not on failure', async () => {
    const order = [];
    emitEvent.mockImplementation(() => order.push('emit'));
    const base = withTransaction.getMockImplementation();
    withTransaction.mockImplementation(async (fn) => { const r = await base(fn); order.push('commit'); return r; });
    const res = await callNext();
    expect(order).toEqual(['commit', 'emit']);
    expect(emitEvent).toHaveBeenCalledWith('visit:called', { visit: res.body.data.visit });
    emitEvent.mockClear();
    await callNext(); // 409
    expect(emitEvent).not.toHaveBeenCalled();
  });

  it('retries after a deadlock and then succeeds', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    let failures = 2;
    failUpdateWith = () => (failures-- > 0 ? 'ER_LOCK_DEADLOCK' : null);
    const res = await callNext();
    expect(res.status).toBe(200);
  });

  it('gives up with a generic 500 after 3 deadlocks', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    failUpdateWith = () => 'ER_LOCK_DEADLOCK';
    const res = await callNext();
    expect(res.status).toBe(500);
    expect(res.body.message).toBe('Something went wrong.');
    expect(emitEvent).not.toHaveBeenCalled();
  });

  it('does not retry other errors', async () => {
    let tries = 0;
    failUpdateWith = () => { tries += 1; return 'ER_DISK_FULL'; };
    expect((await callNext()).status).toBe(500);
    expect(tries).toBe(1);
  });

  it('returns 403 for a reception token and 401 without a token', async () => {
    const forbidden = await callNext('reception');
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.message).toBe('You do not have permission to do this.');
    const { app } = await load();
    expect((await request(app).post('/api/visits/call-next')).status).toBe(401);
    expect(withTransaction).not.toHaveBeenCalled();
  });

  it('contains no medical data', async () => {
    const res = await callNext();
    expect(JSON.stringify([res.body, emitEvent.mock.calls])).not.toMatch(/diagnos|prescription|allerg|notes|symptoms|findings|lab_|attachment|payment|rx_/i);
  });
});
