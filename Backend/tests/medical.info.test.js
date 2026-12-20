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
let patientExists;
let store; // the one patient_medical_info row the fake database holds (or undefined)

beforeEach(() => {
  Object.assign(process.env, ENV);
  calls = [];
  patientExists = true;
  store = undefined;
  query.mockReset();
  query.mockImplementation(async (sql, params) => {
    calls.push({ sql, params });
    if (sql.startsWith('SELECT id FROM patients')) return [patientExists ? [{ id: params[0] }] : []];
    if (sql.includes('FROM patient_medical_info')) return [store ? [{ ...store }] : []];
    if (sql.startsWith('INSERT INTO patient_medical_info')) {
      const [patient_id, blood_type, allergies, chronic_conditions, updated_by] = params;
      store = { patient_id, blood_type, allergies, chronic_conditions, updated_by, updated_at: new Date('2026-12-20T08:00:00.000Z') };
      return [{ affectedRows: 1 }];
    }
    throw new Error(`unexpected SQL: ${sql}`);
  });
});

const url = (id = 231) => `/api/patients/${id}/medical-info`;
async function send(method, { id = 231, role = 'doctor', body } = {}) {
  const { app, token } = await load();
  let r = request(app)[method](url(id));
  if (role) r = r.set('Authorization', `Bearer ${token(role)}`);
  return body === undefined ? r : r.send(body);
}
const valid = { blood_type: 'O+', allergies: ['Penicillin', 'Sulfa drugs'], chronic_conditions: ['Hypertension'] };
const insertCall = () => calls.find((c) => c.sql.startsWith('INSERT'));

describe('GET /api/patients/:id/medical-info', () => {
  it('returns blanks for a patient with no record yet', async () => {
    const res = await send('get');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, message: 'Medical info found.' });
    expect(res.body.data.medical_info).toEqual({ patient_id: 231, blood_type: null, allergies: [], chronic_conditions: [], updated_at: null });
  });

  it('returns the saved record with lists split back into arrays', async () => {
    store = { blood_type: 'AB-', allergies: 'Penicillin\nSulfa drugs', chronic_conditions: null, updated_at: new Date('2026-12-18T07:40:12.000Z') };
    const res = await send('get');
    expect(res.body.data.medical_info).toEqual({ patient_id: 231, blood_type: 'AB-', allergies: ['Penicillin', 'Sulfa drugs'], chronic_conditions: [], updated_at: '2026-12-18T07:40:12.000Z' });
  });

  it('404 for an unknown patient', async () => {
    patientExists = false;
    const res = await send('get', { id: 999 });
    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Patient not found.');
  });
});

describe('PUT /api/patients/:id/medical-info', () => {
  it('saves, then returns what the database now holds', async () => {
    const res = await send('put', { body: valid });
    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Medical info saved.');
    expect(res.body.data.medical_info).toEqual({ patient_id: 231, ...valid, updated_at: '2026-12-20T08:00:00.000Z' });
    expect(insertCall().params).toEqual([231, 'O+', 'Penicillin\nSulfa drugs', 'Hypertension', 2]);
  });

  it('is an upsert: the statement updates an existing row', async () => {
    await send('put', { body: valid });
    expect(insertCall().sql).toMatch(/ON DUPLICATE KEY UPDATE/);
  });

  it('cleans the lists before saving', async () => {
    const res = await send('put', { body: { ...valid, allergies: ['Penicillin', ' penicillin ', '', 'Sulfa'] } });
    expect(res.body.data.medical_info.allergies).toEqual(['Penicillin', 'Sulfa']);
    expect(insertCall().params[2]).toBe('Penicillin\nSulfa');
  });

  it('clears everything with null and empty lists (stored as NULL)', async () => {
    const res = await send('put', { body: { blood_type: null, allergies: [], chronic_conditions: [] } });
    expect(res.status).toBe(200);
    expect(insertCall().params).toEqual([231, null, null, null, 2]);
    expect(res.body.data.medical_info).toMatchObject({ blood_type: null, allergies: [], chronic_conditions: [] });
  });

  it('takes updated_by from the token, and ignores other keys in the body', async () => {
    await send('put', { body: { ...valid, updated_by: 99, patient_id: 5, role: 'reception' } });
    expect(insertCall().params[0]).toBe(231);
    expect(insertCall().params[4]).toBe(2);
  });

  it.each(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'])('accepts the blood type %s', async (blood_type) => {
    expect((await send('put', { body: { ...valid, blood_type } })).status).toBe(200);
  });

  it.each(['C+', 'o+', '', 'O', 5, ['O+'], {}])('400 for the blood type %j', async (blood_type) => {
    const res = await send('put', { body: { ...valid, blood_type } });
    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual([{ field: 'blood_type', message: 'Choose a blood type from the list.' }]);
    expect(calls.some((c) => c.sql.startsWith('INSERT'))).toBe(false);
  });

  it.each(['blood_type', 'allergies', 'chronic_conditions'])('400 when %s is missing (no silent partial update)', async (key) => {
    const body = { ...valid };
    delete body[key];
    const res = await send('put', { body });
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.field)).toEqual([key]);
  });

  it('400 for an empty body, listing all three fields', async () => {
    const res = await send('put', { body: {} });
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.field)).toEqual(['blood_type', 'allergies', 'chronic_conditions']);
  });

  it.each([
    ['allergies', 'Penicillin'],
    ['allergies', null],
    ['allergies', [1]],
    ['allergies', ['a\nb']],
    ['allergies', ['x'.repeat(61)]],
    ['chronic_conditions', Array.from({ length: 21 }, (_, i) => `c${i}`)],
    ['chronic_conditions', [{ name: 'x' }]],
  ])('400 for %s = %j', async (field, value) => {
    const res = await send('put', { body: { ...valid, [field]: value } });
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.field)).toEqual([field]);
  });

  it('does not echo the submitted values in an error', async () => {
    const res = await send('put', { body: { ...valid, allergies: ['SECRET-ALLERGY\nx'] } });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toContain('SECRET-ALLERGY');
  });

  it('404 for an unknown patient, and nothing is written', async () => {
    patientExists = false;
    const res = await send('put', { id: 999, body: valid });
    expect(res.status).toBe(404);
    expect(insertCall()).toBeUndefined();
  });
});

describe('access', () => {
  it.each(['get', 'put'])('reception gets 403 on %s, before the database is touched', async (method) => {
    const res = await send(method, { role: 'reception', body: valid });
    expect(res.status).toBe(403);
    expect(query).not.toHaveBeenCalled();
  });

  it.each(['get', 'put'])('no token gets 401 on %s', async (method) => {
    const res = await send(method, { role: null, body: valid });
    expect(res.status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });

  it.each(['abc', '0', '007', '1.5', '4294967296'])('400 for the id %s', async (id) => {
    const res = await send('get', { id });
    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual([{ field: 'id', message: 'Invalid patient id.' }]);
  });

  it('500 hides database errors', async () => {
    query.mockImplementation(async () => { throw new Error('connect ECONNREFUSED secret-host'); });
    const res = await send('get');
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('secret-host');
  });
});
