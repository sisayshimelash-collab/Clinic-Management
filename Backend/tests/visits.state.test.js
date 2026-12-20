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

const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Addis_Ababa' }).format(new Date());
const YESTERDAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Addis_Ababa' }).format(new Date(Date.now() - 86400000));
const STATUSES = ['waiting', 'called', 'in_consultation', 'completed', 'skipped', 'cancelled'];

let visits;
let updates; // every UPDATE statement and its parameters
let lock;
let failUpdateWith;

const visit = (id, status, extra = {}) => ({
  id, visit_date: TODAY, queue_number: id, status, called_at: null, notified_at: null, started_at: null, completed_at: null, ...extra,
});

const summary = (v) => ({
  id: v.id, visit_date: v.visit_date, queue_number: v.queue_number, reason: 'Fever', status: v.status,
  registered_at: new Date('2026-12-18T07:52:10.000Z'), called_at: v.called_at, notified_at: v.notified_at,
  started_at: v.started_at, completed_at: v.completed_at,
  p_id: 231, p_full_name: 'Mulu Alemu', p_phone: '0911223344', p_birth_date: null, p_age: 34, p_sex: 'female',
});

const NOW = new Date('2026-12-18T09:30:00.000Z');

function makeConn() {
  return {
    query: async (sql, params) => {
      if (sql.includes('FOR UPDATE')) {
        return [visits.filter((v) => v.visit_date === params[0]).map(({ id, status, queue_number }) => ({ id, status, queue_number }))];
      }
      if (sql.startsWith('SELECT id FROM visits WHERE id = ?')) return [visits.filter((v) => v.id === params[0]).map((v) => ({ id: v.id }))];
      if (sql.startsWith('UPDATE visits SET status = ?')) {
        updates.push({ sql, params });
        if (failUpdateWith) { const code = failUpdateWith(); if (code) throw Object.assign(new Error('x'), { code }); }
        const v = visits.find((x) => x.id === params[1]);
        v.status = params[0];
        if (sql.includes('started_at = UTC_TIMESTAMP()')) v.started_at = NOW;
        if (sql.includes('completed_at = UTC_TIMESTAMP()')) v.completed_at = NOW;
        if (sql.includes('called_at = UTC_TIMESTAMP()')) v.called_at = NOW;
        if (sql.includes('notified_at = NULL')) v.notified_at = null;
        return [{ affectedRows: 1 }];
      }
      if (sql.includes('FROM visits v')) return [[summary(visits.find((x) => x.id === params[0]))]];
      throw new Error(`unexpected SQL: ${sql}`);
    },
  };
}

beforeEach(() => {
  Object.assign(process.env, BASE_ENV);
  visits = [];
  updates = [];
  lock = Promise.resolve();
  failUpdateWith = null;
  poolQuery.mockReset();
  emitEvent.mockReset();
  withTransaction.mockReset();
  withTransaction.mockImplementation(async (fn) => {
    const previous = lock;
    let release;
    lock = new Promise((resolve) => { release = resolve; });
    await previous;
    try {
      return await fn(makeConn());
    } finally {
      release();
    }
  });
});

afterEach(() => vi.restoreAllMocks());

async function act(action, id, role = 'doctor') {
  const { app, token } = await load();
  return request(app).post(`/api/visits/${id}/${action}`).set('Authorization', `Bearer ${token(role)}`);
}

describe('allowed transitions', () => {
  it('start: called to in_consultation, sets started_at', async () => {
    visits = [visit(1, 'called', { called_at: new Date('2026-12-18T09:00:00.000Z') })];
    const res = await act('start', 1);
    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Visit updated.');
    expect(res.body.data.visit).toMatchObject({ id: 1, status: 'in_consultation', started_at: '2026-12-18T09:30:00.000Z', completed_at: null });
    expect(emitEvent).toHaveBeenCalledWith('visit:updated', { visit: res.body.data.visit });
  });

  it('complete: works with no notes row at all (FR-22): sets completed_at, touches only the visits table', async () => {
    visits = [visit(1, 'in_consultation', { started_at: new Date('2026-12-18T09:10:00.000Z') })];
    const res = await act('complete', 1);
    expect(res.status).toBe(200);
    expect(res.body.data.visit).toMatchObject({ status: 'completed', completed_at: '2026-12-18T09:30:00.000Z' });
    expect(updates).toHaveLength(1);
    expect(updates[0].sql).toMatch(/^UPDATE visits SET/);
    expect(emitEvent).toHaveBeenCalledWith('visit:updated', expect.anything());
  });

  it('skip: called to skipped, no timestamp change', async () => {
    visits = [visit(1, 'called', { called_at: new Date('2026-12-18T09:00:00.000Z') })];
    const res = await act('skip', 1);
    expect(res.status).toBe(200);
    expect(res.body.data.visit).toMatchObject({ status: 'skipped', called_at: '2026-12-18T09:00:00.000Z' });
    expect(updates[0].sql).toBe('UPDATE visits SET status = ? WHERE id = ?');
    expect(emitEvent).toHaveBeenCalledWith('visit:updated', expect.anything());
  });

  it('recall of a called visit keeps it called, renews called_at and clears notified_at', async () => {
    visits = [visit(1, 'called', { called_at: new Date('2026-12-18T09:00:00.000Z'), notified_at: new Date('2026-12-18T09:01:00.000Z') })];
    const res = await act('recall', 1);
    expect(res.status).toBe(200);
    expect(res.body.data.visit).toMatchObject({ status: 'called', called_at: '2026-12-18T09:30:00.000Z', notified_at: null });
    expect(emitEvent).toHaveBeenCalledWith('visit:called', { visit: res.body.data.visit });
  });

  it('recall of a skipped visit works when nobody else is active', async () => {
    visits = [visit(1, 'skipped'), visit(2, 'waiting'), visit(3, 'completed')];
    const res = await act('recall', 1);
    expect(res.status).toBe(200);
    expect(res.body.data.visit.status).toBe('called');
    expect(emitEvent).toHaveBeenCalledWith('visit:called', expect.anything());
  });

  it.each(['called', 'in_consultation'])('recall of a skipped visit while another is %s returns 409', async (other) => {
    visits = [visit(1, 'skipped'), visit(2, other)];
    const res = await act('recall', 1);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Another patient is already called or in consultation.');
    expect(updates).toHaveLength(0);
    expect(emitEvent).not.toHaveBeenCalled();
  });

  it('a skipped visit is not picked by call-next afterwards (it stays skipped)', async () => {
    visits = [visit(1, 'called')];
    await act('skip', 1);
    expect(visits[0].status).toBe('skipped');
  });
});

describe('refused transitions', () => {
  const ALLOWED = {
    start: ['called'], complete: ['in_consultation'], skip: ['called'], recall: ['called', 'skipped'],
  };
  const cases = Object.entries(ALLOWED).flatMap(([action, ok]) => STATUSES.filter((s) => !ok.includes(s)).map((status) => [action, status]));

  it.each(cases)('%s on a %s visit returns 409 and changes nothing', async (action, status) => {
    visits = [visit(1, status)];
    const res = await act(action, 1);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(`Cannot ${action} a visit that is ${status.replace(/_/g, ' ')}.`);
    expect(updates).toHaveLength(0);
    expect(visits[0].status).toBe(status);
    expect(emitEvent).not.toHaveBeenCalled();
  });

  it('uses the readable status in the message', async () => {
    visits = [visit(1, 'in_consultation')];
    expect((await act('skip', 1)).body.message).toBe('Cannot skip a visit that is in consultation.');
  });
});

describe('which visit', () => {
  it('returns 409 for a visit from an earlier day', async () => {
    visits = [visit(1, 'called', { visit_date: YESTERDAY })];
    const res = await act('start', 1);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('This visit is from an earlier day.');
    expect(updates).toHaveLength(0);
  });

  it('returns 404 for an unknown id', async () => {
    visits = [visit(1, 'called')];
    const res = await act('start', 999);
    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Visit not found.');
  });

  it.each(['abc', '0', '-1', '1.5', '99999999999', '01'])('returns 400 for id %s', async (id) => {
    const res = await act('start', id);
    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe('id');
    expect(withTransaction).not.toHaveBeenCalled();
  });

  it('only changes the visit it was asked to change', async () => {
    visits = [visit(1, 'completed'), visit(2, 'called'), visit(3, 'waiting')];
    await act('start', 2);
    expect(visits.map((v) => v.status)).toEqual(['completed', 'in_consultation', 'waiting']);
  });
});

describe('access', () => {
  it.each(['start', 'complete', 'skip', 'recall'])('%s: 403 for reception, 401 without a token', async (action) => {
    visits = [visit(1, 'called')];
    const forbidden = await act(action, 1, 'reception');
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.message).toBe('You do not have permission to do this.');
    const { app } = await load();
    expect((await request(app).post(`/api/visits/1/${action}`)).status).toBe(401);
    expect(withTransaction).not.toHaveBeenCalled();
    expect(visits[0].status).toBe('called');
  });

  it('does not expose other actions', async () => {
    visits = [visit(1, 'waiting')];
    const res = await act('cancel-everything', 1);
    expect(res.status).toBe(404);
    expect(visits[0].status).toBe('waiting');
  });
});

describe('safety', () => {
  it('two simultaneous start requests on the same visit: one 200, one 409', async () => {
    visits = [visit(1, 'called')];
    const { app, token } = await load();
    const results = await Promise.all([1, 2].map(() => request(app).post('/api/visits/1/start').set('Authorization', `Bearer ${token('doctor')}`)));
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(updates).toHaveLength(1);
    expect(emitEvent).toHaveBeenCalledTimes(1);
  });

  it('the UPDATE only uses fixed text and the validated id, never request values', async () => {
    visits = [visit(7, 'called')];
    const { app, token } = await load();
    await request(app).post('/api/visits/7/start?status=completed&set=1').set('Authorization', `Bearer ${token('doctor')}`)
      .send({ status: 'completed', set: "1; DROP TABLE visits", id: 99, to: 'cancelled' });
    expect(updates).toHaveLength(1);
    expect(updates[0].sql).toBe('UPDATE visits SET status = ?, started_at = UTC_TIMESTAMP() WHERE id = ?');
    expect(updates[0].params).toEqual(['in_consultation', 7]);
  });

  it('retries after a deadlock and then succeeds', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    visits = [visit(1, 'called')];
    let failures = 2;
    failUpdateWith = () => (failures-- > 0 ? 'ER_LOCK_DEADLOCK' : null);
    expect((await act('start', 1)).status).toBe(200);
  });

  it('gives a generic 500 after 3 deadlocks and emits nothing', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    visits = [visit(1, 'called')];
    failUpdateWith = () => 'ER_LOCK_DEADLOCK';
    const res = await act('start', 1);
    expect(res.status).toBe(500);
    expect(res.body.message).toBe('Something went wrong.');
    expect(emitEvent).not.toHaveBeenCalled();
  });

  it('contains no medical data', async () => {
    visits = [visit(1, 'called')];
    const res = await act('start', 1);
    expect(JSON.stringify([res.body, emitEvent.mock.calls])).not.toMatch(/diagnos|prescription|allerg|notes|symptoms|findings|lab_|attachment|payment|rx_/i);
  });
});
