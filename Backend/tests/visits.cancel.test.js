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
let visits;
let updates;
let lock;
let failUpdateWith;

const visit = (id, status) => ({ id, visit_date: '2026-12-18', queue_number: id, status });
const summary = (v) => ({
  id: v.id, visit_date: v.visit_date, queue_number: v.queue_number, reason: 'Fever', status: v.status,
  registered_at: new Date('2026-12-18T07:52:10.000Z'), called_at: null, notified_at: null, started_at: null, completed_at: null,
  p_id: 231, p_full_name: 'Mulu Alemu', p_phone: '0911223344', p_birth_date: null, p_age: 34, p_sex: 'female',
});

function makeConn() {
  return {
    query: async (sql, params) => {
      if (sql.startsWith('SELECT status FROM visits WHERE id = ?')) {
        expect(sql).toContain('FOR UPDATE');
        return [visits.filter((v) => v.id === params[0]).map((v) => ({ status: v.status }))];
      }
      if (sql.includes('FOR UPDATE')) { // Call Next's lock over today's visits
        return [visits.map(({ id, status, queue_number }) => ({ id, status, queue_number }))];
      }
      if (sql.startsWith("UPDATE visits SET status = 'cancelled'")) {
        updates.push({ sql, params });
        if (failUpdateWith) { const code = failUpdateWith(); if (code) throw Object.assign(new Error('x'), { code }); }
        visits.find((v) => v.id === params[0]).status = 'cancelled';
        return [{ affectedRows: 1 }];
      }
      if (sql.startsWith("UPDATE visits SET status = 'called'")) {
        visits.find((v) => v.id === params[0]).status = 'called';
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

async function cancel(id, role = 'reception') {
  const { app, token } = await load();
  return request(app).post(`/api/visits/${id}/cancel`).set('Authorization', `Bearer ${token(role)}`);
}

describe('POST /api/visits/:id/cancel', () => {
  it('cancels a waiting visit', async () => {
    visits = [visit(1, 'waiting')];
    const res = await cancel(1);
    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Visit cancelled.');
    expect(res.body.data.visit).toMatchObject({ id: 1, status: 'cancelled', queue_number: 1 });
    expect(updates[0].sql).toBe("UPDATE visits SET status = 'cancelled' WHERE id = ?");
    expect(updates[0].params).toEqual([1]);
  });

  it('keeps the queue number of the cancelled visit', async () => {
    visits = [visit(1, 'waiting'), visit(2, 'waiting')];
    const res = await cancel(2);
    expect(res.body.data.visit.queue_number).toBe(2);
  });

  it.each(STATUSES.filter((s) => s !== 'waiting'))('refuses a %s visit with 409 and changes nothing', async (status) => {
    visits = [visit(1, status)];
    const res = await cancel(1);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Only a waiting visit can be cancelled.');
    expect(visits[0].status).toBe(status);
    expect(updates).toHaveLength(0);
    expect(emitEvent).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown id', async () => {
    visits = [visit(1, 'waiting')];
    const res = await cancel(999);
    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Visit not found.');
  });

  it.each(['abc', '0', '-1', '1.5', '99999999999'])('returns 400 for id %s', async (id) => {
    const res = await cancel(id);
    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe('id');
    expect(withTransaction).not.toHaveBeenCalled();
  });

  it('only cancels the visit it was asked to', async () => {
    visits = [visit(1, 'waiting'), visit(2, 'waiting'), visit(3, 'waiting')];
    await cancel(2);
    expect(visits.map((v) => v.status)).toEqual(['waiting', 'cancelled', 'waiting']);
  });

  it('returns 403 for a doctor token and 401 without a token', async () => {
    visits = [visit(1, 'waiting')];
    const forbidden = await cancel(1, 'doctor');
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.message).toBe('You do not have permission to do this.');
    const { app } = await load();
    expect((await request(app).post('/api/visits/1/cancel')).status).toBe(401);
    expect(visits[0].status).toBe('waiting');
    expect(withTransaction).not.toHaveBeenCalled();
  });

  it('emits visit:updated with the visit, after the commit, and only on success', async () => {
    visits = [visit(1, 'waiting')];
    const order = [];
    emitEvent.mockImplementation(() => order.push('emit'));
    const base = withTransaction.getMockImplementation();
    withTransaction.mockImplementation(async (fn) => { const r = await base(fn); order.push('commit'); return r; });
    const res = await cancel(1);
    expect(order).toEqual(['commit', 'emit']);
    expect(emitEvent).toHaveBeenCalledWith('visit:updated', { visit: res.body.data.visit });
    emitEvent.mockClear();
    await cancel(1); // already cancelled -> 409
    expect(emitEvent).not.toHaveBeenCalled();
  });

  it('two simultaneous cancels: one 200, one 409', async () => {
    visits = [visit(1, 'waiting')];
    const { app, token } = await load();
    const results = await Promise.all([1, 2].map(() => request(app).post('/api/visits/1/cancel').set('Authorization', `Bearer ${token('reception')}`)));
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(emitEvent).toHaveBeenCalledTimes(1);
  });

  it.each([['cancel first'], ['call-next first']])('cancel and call-next together on the only waiting visit (%s): never both succeed', async (order) => {
    visits = [visit(1, 'waiting')];
    const { app, token } = await load();
    const doCancel = () => request(app).post('/api/visits/1/cancel').set('Authorization', `Bearer ${token('reception')}`);
    const doCall = () => request(app).post('/api/visits/call-next').set('Authorization', `Bearer ${token('doctor')}`);
    const [a, b] = await Promise.all(order === 'cancel first' ? [doCancel(), doCall()] : [doCall(), doCancel()]);
    const cancelRes = order === 'cancel first' ? a : b;
    const callRes = order === 'cancel first' ? b : a;
    if (cancelRes.status === 200) {
      expect(callRes.status).toBe(404);
      expect(visits[0].status).toBe('cancelled');
    } else {
      expect(cancelRes.status).toBe(409);
      expect(callRes.status).toBe(200);
      expect(visits[0].status).toBe('called');
    }
  });

  it('a cancelled visit is never picked by call-next', async () => {
    visits = [visit(1, 'waiting'), visit(2, 'waiting')];
    await cancel(1);
    const { app, token } = await load();
    const res = await request(app).post('/api/visits/call-next').set('Authorization', `Bearer ${token('doctor')}`);
    expect(res.status).toBe(200);
    expect(res.body.data.visit.queue_number).toBe(2);
  });

  it('retries after a deadlock, then gives a generic 500 if it keeps happening', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    visits = [visit(1, 'waiting')];
    let failures = 2;
    failUpdateWith = () => (failures-- > 0 ? 'ER_LOCK_DEADLOCK' : null);
    expect((await cancel(1)).status).toBe(200);
    visits = [visit(1, 'waiting')];
    failUpdateWith = () => 'ER_LOCK_DEADLOCK';
    const res = await cancel(1);
    expect(res.status).toBe(500);
    expect(res.body.message).toBe('Something went wrong.');
  });

  it('contains no medical data', async () => {
    visits = [visit(1, 'waiting')];
    const res = await cancel(1);
    expect(JSON.stringify([res.body, emitEvent.mock.calls])).not.toMatch(/diagnos|prescription|allerg|notes|symptoms|findings|lab_|attachment|payment|rx_/i);
  });
});
