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

const STATUSES = ['waiting', 'called', 'in_consultation', 'completed', 'skipped', 'cancelled'];
const NOTIFIED = new Date('2026-12-18T08:11:30.000Z');
let visits;
let updates;
let lock;
let failUpdateWith;

const visit = (id, status, extra = {}) => ({
  id, visit_date: '2026-12-18', queue_number: id, status, called_at: new Date('2026-12-18T08:10:00.000Z'), notified_at: null, ...extra,
});
const summary = (v) => ({
  id: v.id, visit_date: v.visit_date, queue_number: v.queue_number, reason: 'Fever', status: v.status,
  registered_at: new Date('2026-12-18T07:52:10.000Z'), called_at: v.called_at, notified_at: v.notified_at, started_at: null, completed_at: null,
  p_id: 231, p_full_name: 'Mulu Alemu', p_phone: '0911223344', p_birth_date: null, p_age: 34, p_sex: 'female',
});

function makeConn() {
  return {
    query: async (sql, params) => {
      if (sql.startsWith('SELECT status, notified_at FROM visits WHERE id = ?')) {
        expect(sql).toContain('FOR UPDATE');
        return [visits.filter((v) => v.id === params[0]).map(({ status, notified_at }) => ({ status, notified_at }))];
      }
      if (sql.startsWith('UPDATE visits SET notified_at = UTC_TIMESTAMP()')) {
        updates.push({ sql, params });
        if (failUpdateWith) { const code = failUpdateWith(); if (code) throw Object.assign(new Error('x'), { code }); }
        visits.find((v) => v.id === params[0]).notified_at = NOTIFIED;
        return [{ affectedRows: 1 }];
      }
      if (sql.includes('FROM visits v')) return [[summary(visits.find((x) => x.id === params[0]))]];
      // Recall, as T-17 does it: renews called_at and clears notified_at.
      if (sql.includes('FOR UPDATE')) return [visits.map(({ id, status, queue_number }) => ({ id, status, queue_number }))];
      if (sql.startsWith('UPDATE visits SET status = ?')) {
        const v = visits.find((x) => x.id === params[1]);
        v.status = params[0];
        v.notified_at = null;
        return [{ affectedRows: 1 }];
      }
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

async function notify(id, role = 'reception') {
  const { app, token } = await load();
  return request(app).post(`/api/visits/${id}/notified`).set('Authorization', `Bearer ${token(role)}`);
}
async function recall(id) {
  const { app, token } = await load();
  return request(app).post(`/api/visits/${id}/recall`).set('Authorization', `Bearer ${token('doctor')}`);
}

describe('POST /api/visits/:id/notified', () => {
  it('sets notified_at on a called visit and emits visit:notified', async () => {
    visits = [visit(1, 'called')];
    const res = await notify(1);
    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Patient marked as notified.');
    expect(res.body.data.visit).toMatchObject({ id: 1, status: 'called', notified_at: '2026-12-18T08:11:30.000Z' });
    expect(emitEvent).toHaveBeenCalledTimes(1);
    expect(emitEvent).toHaveBeenCalledWith('visit:notified', { visit: res.body.data.visit });
  });

  it('a second request returns 200 with the same notified_at and emits nothing more', async () => {
    visits = [visit(1, 'called')];
    const first = await notify(1);
    const second = await notify(1);
    expect(second.status).toBe(200);
    expect(second.body.data.visit.notified_at).toBe(first.body.data.visit.notified_at);
    expect(updates).toHaveLength(1);
    expect(emitEvent).toHaveBeenCalledTimes(1);
  });

  it('ten rapid double-clicks: one update, one event, all 200', async () => {
    visits = [visit(1, 'called')];
    const { app, token } = await load();
    const results = await Promise.all(Array.from({ length: 10 }, () => request(app).post('/api/visits/1/notified').set('Authorization', `Bearer ${token('reception')}`)));
    expect(results.map((r) => r.status)).toEqual(Array(10).fill(200));
    expect(updates).toHaveLength(1);
    expect(emitEvent).toHaveBeenCalledTimes(1);
  });

  it.each(STATUSES.filter((s) => s !== 'called'))('returns 409 for a %s visit', async (status) => {
    visits = [visit(1, status)];
    const res = await notify(1);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('This patient is not being called.');
    expect(updates).toHaveLength(0);
    expect(emitEvent).not.toHaveBeenCalled();
  });

  it('after a recall, notified_at is null and notifying works again (with a new event)', async () => {
    visits = [visit(1, 'called')];
    await notify(1);
    expect(visits[0].notified_at).not.toBeNull();
    const recalled = await recall(1);
    expect(recalled.status).toBe(200);
    expect(recalled.body.data.visit.notified_at).toBeNull();
    emitEvent.mockClear();
    const again = await notify(1);
    expect(again.status).toBe(200);
    expect(again.body.data.visit.notified_at).toBe('2026-12-18T08:11:30.000Z');
    expect(emitEvent).toHaveBeenCalledWith('visit:notified', expect.anything());
  });

  it('returns 404 for an unknown id', async () => {
    visits = [visit(1, 'called')];
    const res = await notify(999);
    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Visit not found.');
  });

  it.each(['abc', '0', '-1', '1.5', '99999999999'])('returns 400 for id %s', async (id) => {
    const res = await notify(id);
    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe('id');
    expect(withTransaction).not.toHaveBeenCalled();
  });

  it('only marks the visit it was asked about', async () => {
    visits = [visit(1, 'completed'), visit(2, 'called')];
    await notify(2);
    expect(visits.map((v) => v.notified_at)).toEqual([null, NOTIFIED]);
  });

  it('returns 403 for a doctor token and 401 without a token', async () => {
    visits = [visit(1, 'called')];
    const forbidden = await notify(1, 'doctor');
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.message).toBe('You do not have permission to do this.');
    const { app } = await load();
    expect((await request(app).post('/api/visits/1/notified')).status).toBe(401);
    expect(visits[0].notified_at).toBeNull();
    expect(withTransaction).not.toHaveBeenCalled();
  });

  it('retries after a deadlock, then gives a generic 500 if it keeps happening', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    visits = [visit(1, 'called')];
    let failures = 2;
    failUpdateWith = () => (failures-- > 0 ? 'ER_LOCK_DEADLOCK' : null);
    expect((await notify(1)).status).toBe(200);
    visits = [visit(1, 'called')];
    emitEvent.mockClear();
    failUpdateWith = () => 'ER_LOCK_DEADLOCK';
    const res = await notify(1);
    expect(res.status).toBe(500);
    expect(res.body.message).toBe('Something went wrong.');
    expect(emitEvent).not.toHaveBeenCalled();
  });

  it('contains no medical data', async () => {
    visits = [visit(1, 'called')];
    const res = await notify(1);
    expect(JSON.stringify([res.body, emitEvent.mock.calls])).not.toMatch(/diagnos|prescription|allerg|notes|symptoms|findings|lab_|attachment|payment|rx_/i);
  });
});
