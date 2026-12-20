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
vi.mock('../db/config.js', () => ({ pool: { query }, withTransaction: vi.fn() }));

async function load() {
  vi.resetModules();
  const { app } = await import('../index.js');
  const { signToken } = await import('../src/utils/token.js');
  const token = (role) => signToken({ id: role === 'doctor' ? 2 : 1, name: role, role });
  return { app, token };
}

let calls;
let row;

beforeEach(() => {
  Object.assign(process.env, ENV);
  calls = [];
  row = { id: 231, full_name: 'Mulu Alemu', phone: '0911223344', birth_date: null, age: 34, sex: 'female', created_at: new Date('2026-12-18T07:40:12.000Z') };
  query.mockReset();
  query.mockImplementation(async (sql, params) => {
    calls.push({ sql, params });
    if (sql.includes('FROM patients WHERE id = ?')) return [row && params[0] === row.id ? [{ ...row }] : []];
    throw new Error(`unexpected SQL: ${sql}`);
  });
});

async function get(id = 231, role = 'doctor') {
  const { app, token } = await load();
  let r = request(app).get(`/api/patients/${id}`);
  if (role) r = r.set('Authorization', `Bearer ${token(role)}`);
  return r;
}

describe('GET /api/patients/:id', () => {
  it('both roles get 200 with the same body', async () => {
    const a = await get(231, 'doctor');
    const b = await get(231, 'reception');
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(a.body).toEqual(b.body);
    expect(a.body.message).toBe('Patient found.');
  });

  it('returns exactly the T-10 patient keys', async () => {
    const res = await get();
    expect(res.body.data.patient).toEqual({
      id: 231, patient_number: 'P-000231', full_name: 'Mulu Alemu', phone: '0911223344',
      birth_date: null, age: 34, sex: 'female', created_at: '2026-12-18T07:40:12.000Z',
    });
  });

  it('never selects * and names no medical table', async () => {
    await get();
    const sql = calls[0].sql;
    expect(sql).not.toMatch(/\*/);
    expect(sql).not.toMatch(/medical|notes|prescription|lab_results|attachments/i);
    expect(calls).toHaveLength(1);
  });

  it('404 for an unknown id', async () => {
    const res = await get(999);
    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Patient not found.');
  });

  it('400 for a bad id, 401 with no token', async () => {
    expect((await get('abc')).status).toBe(400);
    expect((await get(0)).status).toBe(400);
    expect((await get(231, null)).status).toBe(401);
    expect(calls).toHaveLength(0);
  });

  it('GET /:id/visits still reaches its own handler', async () => {
    query.mockImplementation(async (sql) => {
      if (sql.startsWith('SELECT id FROM patients')) return [[{ id: 231 }]];
      return [[]];
    });
    const { app, token } = await load();
    const res = await request(app).get('/api/patients/231/visits').set('Authorization', `Bearer ${token('doctor')}`);
    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Visits found.');
  });
});
