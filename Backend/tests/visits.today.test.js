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
vi.mock('../db/config.js', () => ({ pool: { query: poolQuery }, withTransaction: vi.fn() }));

async function load() {
  vi.resetModules();
  const { app } = await import('../index.js');
  const { signToken } = await import('../src/utils/token.js');
  const token = (role) => signToken({ id: role === 'doctor' ? 2 : 1, name: role, role });
  return { app, token };
}

const row = (id, queue_number, status, extra = {}) => ({
  id, visit_date: '2026-12-18', queue_number, reason: 'Fever', status,
  registered_at: new Date('2026-12-18T07:52:10.000Z'), called_at: null, notified_at: null, started_at: null, completed_at: null,
  p_id: 231, p_full_name: 'Mulu Alemu', p_phone: '0911223344', p_birth_date: null, p_age: 34, p_sex: 'female',
  ...extra,
});

async function getToday(role = 'reception') {
  const { app, token } = await load();
  return request(app).get('/api/visits/today').set('Authorization', `Bearer ${token(role)}`);
}

afterEach(() => vi.useRealTimers());

describe('GET /api/visits/today', () => {
  beforeEach(() => {
    Object.assign(process.env, BASE_ENV);
    poolQuery.mockReset();
    poolQuery.mockResolvedValue([[]]);
  });

  it('returns the date and the visits in order', async () => {
    poolQuery.mockResolvedValue([[row(57, 1, 'waiting'), row(58, 2, 'completed', { completed_at: new Date('2026-12-18T09:00:00.000Z') })]]);
    const res = await getToday();
    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Today's queue.");
    expect(res.body.data.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(res.body.data.visits).toHaveLength(2);
    expect(res.body.data.visits[0]).toEqual({
      id: 57, visit_date: '2026-12-18', queue_number: 1, reason: 'Fever', status: 'waiting',
      registered_at: '2026-12-18T07:52:10.000Z', called_at: null, notified_at: null, started_at: null, completed_at: null,
      patient: { id: 231, patient_number: 'P-000231', full_name: 'Mulu Alemu', phone: '0911223344', birth_date: null, age: 34, sex: 'female' },
    });
    expect(res.body.data.visits[1].completed_at).toBe('2026-12-18T09:00:00.000Z');
  });

  it('returns an empty list on a quiet day', async () => {
    const res = await getToday();
    expect(res.status).toBe(200);
    expect(res.body.data.visits).toEqual([]);
  });

  it('asks only for today in the clinic time zone, ordered by queue number', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-18T21:30:00Z')); // 00:30 on the 19th in Addis Ababa
    const res = await getToday();
    const [sql, params] = poolQuery.mock.calls[0];
    expect(params).toEqual(['2026-12-19']);
    expect(res.body.data.date).toBe('2026-12-19');
    expect(sql).toMatch(/WHERE v\.visit_date = \?/);
    expect(sql).toMatch(/ORDER BY v\.queue_number ASC/);
  });

  it('does not filter by status, so cancelled and skipped visits are included', async () => {
    const statuses = ['waiting', 'called', 'in_consultation', 'completed', 'skipped', 'cancelled'];
    poolQuery.mockResolvedValue([statuses.map((s, i) => row(i + 1, i + 1, s))]);
    const res = await getToday();
    expect(res.body.data.visits.map((v) => v.status)).toEqual(statuses);
    expect(poolQuery.mock.calls[0][0]).not.toMatch(/v\.status\s*(=|IN|<>|!=)/i);
  });

  it('shows a called visit that has not been notified', async () => {
    poolQuery.mockResolvedValue([[row(57, 1, 'called', { called_at: new Date('2026-12-18T08:00:00.000Z') })]]);
    const res = await getToday('doctor');
    expect(res.body.data.visits[0]).toMatchObject({ status: 'called', called_at: '2026-12-18T08:00:00.000Z', notified_at: null });
  });

  it('contains no medical data', async () => {
    poolQuery.mockResolvedValue([[row(57, 1, 'waiting', { notes: 'secret', diagnosis: 'x', allergies: 'y', rx_sent_at: new Date() })]]);
    const res = await getToday();
    const sql = poolQuery.mock.calls[0][0];
    expect(sql).not.toMatch(/visit_notes|patient_medical_info|prescriptions|lab_results|attachments|payments/i);
    expect(JSON.stringify(res.body)).not.toMatch(/secret|diagnosis|allerg|rx_sent_at|notes/i);
  });

  it('works for both roles', async () => {
    expect((await getToday('reception')).status).toBe(200);
    expect((await getToday('doctor')).status).toBe(200);
  });

  it('returns 401 without a token', async () => {
    const { app } = await load();
    const res = await request(app).get('/api/visits/today');
    expect(res.status).toBe(401);
    expect(poolQuery).not.toHaveBeenCalled();
  });

  it('is not mistaken for a visit id', async () => {
    const res = await getToday();
    expect(res.status).not.toBe(404);
    expect(res.status).not.toBe(400);
  });

  it('returns a generic 500 when the database fails', async () => {
    poolQuery.mockRejectedValue(new Error("Table 'x' doesn't exist"));
    const res = await getToday();
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("doesn't exist");
  });
});
