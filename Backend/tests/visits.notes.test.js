import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

const ENV = {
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
const query = vi.hoisted(() => vi.fn());
const conn = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../db/config.js', () => ({ pool: { query }, withTransaction: async (fn) => fn(conn) }));

async function load() {
  vi.resetModules();
  const { app } = await import('../index.js');
  const { signToken } = await import('../src/utils/token.js');
  const token = (role) => signToken({ id: role === 'doctor' ? 2 : 1, name: role, role });
  return { app, token };
}


let visitStatus; // undefined = no such visit
let store;
let calls;

beforeEach(() => {
  Object.assign(process.env, ENV);
  visitStatus = 'in_consultation';
  store = undefined;
  calls = [];
  query.mockReset();
  conn.query.mockReset();
  query.mockImplementation(async (sql, params) => {
    calls.push({ sql, params });
    if (sql.startsWith('SELECT id FROM visits')) return [visitStatus ? [{ id: params[0] }] : []];
    if (sql.includes('FROM visit_notes')) return [store ? [{ ...store }] : []];
    throw new Error(`unexpected SQL: ${sql}`);
  });
  conn.query.mockImplementation(async (sql, params) => {
    calls.push({ sql, params });
    if (sql.startsWith('SELECT status FROM visits') && sql.endsWith('FOR UPDATE')) return [visitStatus ? [{ status: visitStatus }] : []];
    if (sql.startsWith('INSERT INTO visit_notes')) {
      const [visit_id, symptoms, findings, advice, doctor_id] = params;
      store = { visit_id, symptoms, findings, advice, doctor_id, updated_at: new Date('2026-12-20T08:00:00.000Z') };
      return [{ affectedRows: 1 }];
    }
    if (sql.includes('FROM visit_notes')) return [store ? [{ ...store }] : []];
    throw new Error(`unexpected SQL: ${sql}`);
  });
});

async function send(method, { id = 30, role = 'doctor', body } = {}) {
  const { app, token } = await load();
  let r = request(app)[method](`/api/visits/${id}/notes`);
  if (role) r = r.set('Authorization', `Bearer ${token(role)}`);
  return body === undefined ? r : r.send(body);
}
const valid = { symptoms: 'Chest tightness.', findings: 'BP 150/95.', advice: '' };
const insertCall = () => calls.find((c) => c.sql.startsWith('INSERT'));

describe('GET /api/visits/:id/notes', () => {
  it('returns blanks and updated_at null when there are no notes yet', async () => {
    const res = await send('get');
    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Visit notes found.');
    expect(res.body.data.notes).toEqual({ visit_id: 30, symptoms: '', findings: '', advice: '', updated_at: null });
  });

  it('returns saved notes, and works for a cancelled visit', async () => {
    visitStatus = 'cancelled';
    store = { symptoms: ' a', findings: null, advice: 'c\nd', updated_at: new Date('2026-12-18T07:51:00.000Z') };
    const res = await send('get');
    expect(res.body.data.notes).toEqual({ visit_id: 30, symptoms: ' a', findings: '', advice: 'c\nd', updated_at: '2026-12-18T07:51:00.000Z' });
  });

  it('404 for an unknown visit', async () => {
    visitStatus = undefined;
    const res = await send('get');
    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Visit not found.');
  });

  it('403 for reception, 401 with no token, 400 for a bad id', async () => {
    expect((await send('get', { role: 'reception' })).status).toBe(403);
    expect((await send('get', { role: null })).status).toBe(401);
    expect((await send('get', { id: 'abc' })).status).toBe(400);
    expect(calls).toHaveLength(0);
  });
});

describe('PUT /api/visits/:id/notes', () => {
  it('saves, returns the notes, and takes doctor_id from the token', async () => {
    const res = await send('put', { body: { ...valid, doctor_id: 99 } });
    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Visit notes saved.');
    expect(res.body.data.notes).toEqual({ visit_id: 30, ...valid, updated_at: '2026-12-20T08:00:00.000Z' });
    expect(insertCall().params).toEqual([30, valid.symptoms, valid.findings, '', 2]);
  });

  it('keeps text exactly as typed (leading spaces, line breaks) and only normalises \\r\\n', async () => {
    const res = await send('put', { body: { symptoms: '  indented\r\nsecond line\n\n', findings: ' ', advice: '' } });
    expect(res.status).toBe(200);
    expect(res.body.data.notes.symptoms).toBe('  indented\nsecond line\n\n');
    expect(res.body.data.notes.findings).toBe(' ');
  });

  it('accepts three empty strings', async () => {
    const res = await send('put', { body: { symptoms: '', findings: '', advice: '' } });
    expect(res.status).toBe(200);
  });

  it('accepts exactly 5000 characters and rejects 5001', async () => {
    expect((await send('put', { body: { ...valid, symptoms: 'a'.repeat(5000) } })).status).toBe(200);
    const res = await send('put', { body: { ...valid, symptoms: 'a'.repeat(5001) } });
    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual([{ field: 'symptoms', message: 'Use at most 5000 characters.' }]);
  });

  it('rejects a missing key and a non-string, one error per field', async () => {
    const res = await send('put', { body: { symptoms: 5, advice: '' } });
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.field).sort()).toEqual(['findings', 'symptoms']);
    expect(calls).toHaveLength(0);
  });

  it.each(['waiting', 'called', 'skipped', 'cancelled'])('409 on a %s visit and nothing is written', async (status) => {
    visitStatus = status;
    const res = await send('put', { body: valid });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Notes can be written once the consultation has started.');
    expect(insertCall()).toBeUndefined();
  });

  it.each(['in_consultation', 'completed'])('works on a %s visit and never changes its state', async (status) => {
    visitStatus = status;
    expect((await send('put', { body: valid })).status).toBe(200);
    expect(calls.some((c) => /UPDATE visits/i.test(c.sql))).toBe(false);
  });

  it('locks the visit row before writing', async () => {
    await send('put', { body: valid });
    const sqls = calls.map((c) => c.sql);
    expect(sqls[0]).toMatch(/^SELECT status FROM visits WHERE id = \? FOR UPDATE$/);
    expect(sqls[1]).toMatch(/^INSERT INTO visit_notes/);
  });

  it('two PUTs in a row keep only the second text', async () => {
    await send('put', { body: valid });
    const res = await send('put', { body: { symptoms: 'second', findings: '', advice: '' } });
    expect(res.body.data.notes.symptoms).toBe('second');
    expect(store.findings).toBe('');
  });

  it('404 for an unknown visit; 403 for reception', async () => {
    visitStatus = undefined;
    expect((await send('put', { body: valid })).status).toBe(404);
    expect((await send('put', { role: 'reception', body: valid })).status).toBe(403);
  });

  it('does not put note text in error responses', async () => {
    visitStatus = 'waiting';
    const res = await send('put', { body: { ...valid, symptoms: 'SECRET-DIAGNOSIS' } });
    expect(JSON.stringify(res.body)).not.toContain('SECRET-DIAGNOSIS');
  });
});
