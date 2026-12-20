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

let sqls;
let patientExists;
let receptionRows;
let doctorRows;

beforeEach(() => {
  Object.assign(process.env, ENV);
  sqls = [];
  patientExists = true;
  receptionRows = [
    { id: 30, visit_date: '2026-12-18', reason: 'Itchy rash' },
    { id: 12, visit_date: '2026-10-02', reason: 'Follow-up' },
  ];
  doctorRows = [
    { id: 30, visit_date: '2026-12-18', queue_number: 7, reason: 'Itchy rash', status: 'in_consultation', has_notes: 1, notes_excerpt: 'Red patches on the arm', medicine_count: '2', lab_result_count: '0', attachment_count: '1' },
    { id: 12, visit_date: '2026-10-02', queue_number: 3, reason: 'Follow-up', status: 'completed', has_notes: 0, notes_excerpt: null, medicine_count: 0, lab_result_count: 1, attachment_count: 0 },
  ];
  query.mockReset();
  query.mockImplementation(async (sql, params) => {
    sqls.push({ sql, params });
    if (sql.startsWith('SELECT id FROM patients')) return [patientExists ? [{ id: params[0] }] : []];
    if (sql.includes('FROM visits v')) return [doctorRows];
    if (sql.includes('FROM visits')) return [receptionRows];
    throw new Error(`unexpected SQL: ${sql}`);
  });
});

async function get(id = 231, role = 'doctor') {
  const { app, token } = await load();
  const r = request(app).get(`/api/patients/${id}/visits`);
  return role ? r.set('Authorization', `Bearer ${token(role)}`) : r;
}

describe('GET /api/patients/:id/visits: doctor', () => {
  it('returns the visits with a record summary for each', async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, message: 'Visits found.', data: { count: 2 } });
    expect(res.body.data.visits[0]).toEqual({
      id: 30, visit_date: '2026-12-18', queue_number: 7, reason: 'Itchy rash', status: 'in_consultation',
      records: { has_notes: true, notes_excerpt: 'Red patches on the arm', medicine_count: 2, lab_result_count: 0, attachment_count: 1 },
    });
    expect(res.body.data.visits[1].records).toEqual({ has_notes: false, notes_excerpt: null, medicine_count: 0, lab_result_count: 1, attachment_count: 0 });
  });

  it('asks for newest first, skips cancelled visits and is limited to one patient', async () => {
    await get(231);
    const { sql, params } = sqls.find((c) => c.sql.includes('FROM visits v'));
    expect(sql).toMatch(/ORDER BY v\.visit_date DESC, v\.queue_number DESC/);
    expect(sql).toMatch(/status <> 'cancelled'/);
    expect(sql).toMatch(/LIMIT 200/);
    expect(params).toEqual([231]);
  });

  it('returns an empty list for a patient with no visits', async () => {
    doctorRows = [];
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ visits: [], count: 0 });
  });
});

describe('GET /api/patients/:id/visits: reception sees dates and reasons only', () => {
  it('returns exactly id, date and reason', async () => {
    const res = await get(231, 'reception');
    expect(res.status).toBe(200);
    expect(res.body.data.visits).toEqual([
      { id: 30, visit_date: '2026-12-18', reason: 'Itchy rash' },
      { id: 12, visit_date: '2026-10-02', reason: 'Follow-up' },
    ]);
  });

  it('never queries a medical table, even if a row somehow carried extra columns', async () => {
    receptionRows = [{ id: 30, visit_date: '2026-12-18', reason: 'Rash', status: 'completed', notes_excerpt: 'secret', medicine_count: 3, queue_number: 4 }];
    const res = await get(231, 'reception');
    expect(res.body.data.visits[0]).toEqual({ id: 30, visit_date: '2026-12-18', reason: 'Rash' });
    const all = sqls.map((c) => c.sql).join('\n');
    for (const table of ['visit_notes', 'prescriptions', 'lab_results', 'attachments', 'patient_medical_info', 'payments']) {
      expect(all).not.toContain(table);
    }
    expect(JSON.stringify(res.body)).not.toContain('secret');
  });
});

describe('GET /api/patients/:id/visits: refusals', () => {
  it('404 for an unknown patient, before reading any visit', async () => {
    patientExists = false;
    const res = await get(999);
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ success: false, message: 'Patient not found.' });
    expect(sqls).toHaveLength(1);
  });

  it('401 without a token', async () => {
    const res = await get(231, null);
    expect(res.status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });

  it.each(['abc', '0', '-1', '1.5', '007', '4294967296', '1e3'])('400 for the patient id %s', async (id) => {
    const res = await get(id);
    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual([{ field: 'id', message: 'Invalid patient id.' }]);
    expect(query).not.toHaveBeenCalled();
  });

  it('500 hides the database error', async () => {
    query.mockImplementation(async () => { throw new Error('connect ECONNREFUSED secret-host'); });
    const res = await get();
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('secret-host');
  });
});
