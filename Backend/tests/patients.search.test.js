import { describe, it, expect, vi, beforeEach } from 'vitest';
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
const query = vi.hoisted(() => vi.fn());
vi.mock('../db/config.js', () => ({ pool: { query }, withTransaction: vi.fn() }));

async function load() {
  vi.resetModules();
  const { app } = await import('../index.js');
  const { signToken } = await import('../src/utils/token.js');
  const token = (role) => signToken({ id: role === 'doctor' ? 2 : 1, name: role, role });
  return { app, token };
}

const row = (id, name, extra = {}) => ({
  id, full_name: name, phone: '0911223344', birth_date: null, age: 34, sex: 'female',
  created_at: new Date('2026-12-18T07:40:12.000Z'), ...extra,
});

describe('GET /api/patients?search=', () => {
  beforeEach(() => {
    Object.assign(process.env, BASE_ENV);
    query.mockReset();
    query.mockResolvedValue([[]]);
  });

  it('returns patients with a formatted number and an ISO date', async () => {
    query.mockResolvedValue([[row(231, 'Mulu Alemu')]]);
    const { app, token } = await load();
    const res = await request(app).get('/api/patients?search=mulu').set('Authorization', `Bearer ${token('reception')}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      message: 'Patients found.',
      data: {
        patients: [{
          id: 231, patient_number: 'P-000231', full_name: 'Mulu Alemu', phone: '0911223344',
          birth_date: null, age: 34, sex: 'female', created_at: '2026-12-18T07:40:12.000Z',
        }],
        count: 1,
      },
    });
  });

  it('works for a doctor token', async () => {
    const { app, token } = await load();
    const res = await request(app).get('/api/patients?search=mulu').set('Authorization', `Bearer ${token('doctor')}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ patients: [], count: 0 });
  });

  it('returns 401 without a token', async () => {
    const { app } = await load();
    const res = await request(app).get('/api/patients?search=mulu');
    expect(res.status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });

  it.each(['', 'a', ' a ', '   ', 'x'.repeat(61)])('rejects %j with 400', async (search) => {
    const { app, token } = await load();
    const res = await request(app).get('/api/patients').query({ search }).set('Authorization', `Bearer ${token('reception')}`);
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Validation failed.');
    expect(query).not.toHaveBeenCalled();
  });

  it('rejects a missing search and an array search', async () => {
    const { app, token } = await load();
    const auth = `Bearer ${token('reception')}`;
    expect((await request(app).get('/api/patients').set('Authorization', auth)).status).toBe(400);
    expect((await request(app).get('/api/patients?search[]=ab&search[]=cd').set('Authorization', auth)).status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });

  it('trims the text and uses parameters, never string building', async () => {
    const { app, token } = await load();
    await request(app).get('/api/patients').query({ search: "  mulu'; DROP TABLE patients;--  " }).set('Authorization', `Bearer ${token('reception')}`);
    const [sql, params] = query.mock.calls[0];
    expect(sql).not.toContain('DROP');
    expect(sql).toContain('LIMIT 20');
    expect(params[0]).toBe("%mulu'; DROP TABLE patients;--%");
  });

  it('escapes LIKE wildcards', async () => {
    const { app, token } = await load();
    await request(app).get('/api/patients').query({ search: '50%_\\' }).set('Authorization', `Bearer ${token('reception')}`);
    const [, params] = query.mock.calls[0];
    expect(params[0]).toBe('%50\\%\\_\\\\%');
    expect(params[1]).toBe(params[0]);
  });

  it.each([['P-000231', 231], ['p-231', 231], ['231', 231], ['mulu', 0], ['0911', 0], ['P-000000', 0]])(
    'search %s uses id %i',
    async (search, id) => {
      const { app, token } = await load();
      await request(app).get('/api/patients').query({ search }).set('Authorization', `Bearer ${token('reception')}`);
      const [, params] = query.mock.calls[0];
      expect(params.slice(2)).toEqual([id, id]);
    },
  );

  it('selects no medical columns', async () => {
    const { app, token } = await load();
    await request(app).get('/api/patients?search=mulu').set('Authorization', `Bearer ${token('doctor')}`);
    const [sql] = query.mock.calls[0];
    expect(sql).toMatch(/FROM\s+patients/);
    expect(sql).not.toMatch(/visits|diagnos|note|prescription|lab/i);
  });

  it('does not leak extra columns from a row', async () => {
    query.mockResolvedValue([[row(5, 'Sara', { diagnosis: 'secret', password_hash: 'x' })]]);
    const { app, token } = await load();
    const res = await request(app).get('/api/patients?search=sara').set('Authorization', `Bearer ${token('reception')}`);
    expect(Object.keys(res.body.data.patients[0]).sort()).toEqual(
      ['age', 'birth_date', 'created_at', 'full_name', 'id', 'patient_number', 'phone', 'sex'],
    );
  });
});
