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
const withTransaction = vi.hoisted(() => vi.fn());
vi.mock('../db/config.js', () => ({ pool: { query }, withTransaction }));

async function load() {
  vi.resetModules();
  const { app } = await import('../index.js');
  const { signToken } = await import('../src/utils/token.js');
  const token = (role) => signToken({ id: role === 'doctor' ? 2 : 1, name: role, role });
  return { app, token };
}

let store; // the one patient row the fake database holds (or null)
let calls; // every SQL statement the service ran

function setPatient(extra = {}) {
  store = {
    id: 231, full_name: 'Mulu Alemu', phone: '0911223344', birth_date: null, age: 34, sex: 'female',
    created_at: new Date('2026-12-18T07:40:12.000Z'), ...extra,
  };
}

beforeEach(() => {
  Object.assign(process.env, BASE_ENV);
  calls = [];
  setPatient();
  query.mockReset();
  withTransaction.mockReset();
  const conn = {
    query: async (sql, params) => {
      calls.push({ sql, params });
      if (sql.startsWith('UPDATE')) {
        const cols = [...sql.matchAll(/(\w+) = \?/g)].map((m) => m[1]).filter((c) => c !== 'id');
        cols.forEach((c, i) => { store[c] = params[i]; });
        return [{ affectedRows: 1 }];
      }
      return [store && params[0] === store.id ? [{ ...store }] : []];
    },
  };
  withTransaction.mockImplementation(async (fn) => fn(conn));
});

async function patch(body, { id = 231, role = 'reception' } = {}) {
  const { app, token } = await load();
  return request(app).patch(`/api/patients/${id}`).set('Authorization', `Bearer ${token(role)}`).send(body);
}
const updateCall = () => calls.find((c) => c.sql.startsWith('UPDATE'));

describe('PATCH /api/patients/:id', () => {
  it('changes only the phone and leaves the other fields alone', async () => {
    const res = await patch({ phone: '0922 33 44 55' });
    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Patient updated.');
    expect(res.body.data.patient).toEqual({
      id: 231, patient_number: 'P-000231', full_name: 'Mulu Alemu', phone: '0922334455',
      birth_date: null, age: 34, sex: 'female', created_at: '2026-12-18T07:40:12.000Z',
    });
    expect(updateCall().sql).toBe('UPDATE patients SET phone = ? WHERE id = ?');
    expect(updateCall().params).toEqual(['0922334455', 231]);
  });

  it('updates several fields at once and trims the name', async () => {
    const res = await patch({ full_name: '  Mulu Alemu Bekele ', age: 35, phone: null });
    expect(res.status).toBe(200);
    expect(res.body.data.patient).toMatchObject({ full_name: 'Mulu Alemu Bekele', age: 35, phone: null });
  });

  it('locks the row while it checks and updates', async () => {
    await patch({ age: 40 });
    expect(calls[0].sql).toContain('FOR UPDATE');
  });

  it('returns 400 when clearing age on a patient with no birth date', async () => {
    const res = await patch({ age: null });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Validation failed.');
    expect(res.body.errors).toEqual([{ field: 'age', message: 'Enter an age or a birth date.' }]);
    expect(updateCall()).toBeUndefined();
  });

  it('succeeds when clearing age on a patient who has a birth date', async () => {
    setPatient({ birth_date: '1990-05-17' });
    const res = await patch({ age: null });
    expect(res.status).toBe(200);
    expect(res.body.data.patient).toMatchObject({ age: null, birth_date: '1990-05-17' });
  });

  it('returns 400 when clearing the birth date leaves nothing', async () => {
    setPatient({ birth_date: '1990-05-17', age: null });
    const res = await patch({ birth_date: null });
    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe('age');
  });

  it('allows swapping a birth date for an age in one request', async () => {
    setPatient({ birth_date: '1990-05-17', age: null });
    const res = await patch({ birth_date: null, age: 36 });
    expect(res.status).toBe(200);
    expect(res.body.data.patient).toMatchObject({ birth_date: null, age: 36 });
  });

  it('keeps an age exactly as entered when only the birth date changes', async () => {
    const res = await patch({ birth_date: '1990-05-17' });
    expect(res.status).toBe(200);
    expect(res.body.data.patient).toMatchObject({ birth_date: '1990-05-17', age: 34 });
  });

  it('clears sex and treats an empty phone as NULL', async () => {
    const res = await patch({ sex: null, phone: '' });
    expect(res.status).toBe(200);
    expect(res.body.data.patient).toMatchObject({ sex: null, phone: null });
  });

  it.each([{}, { unknown: 1 }, { id: 5, role: 'doctor' }])('returns 400 "Nothing to update." for %j', async (body) => {
    const res = await patch(body);
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Nothing to update.');
    expect(updateCall()).toBeUndefined();
  });

  it('ignores unknown keys next to real ones', async () => {
    const res = await patch({ phone: '0922334455', id: 999, role: 'doctor', created_at: '2000-01-01', diagnosis: 'x' });
    expect(res.status).toBe(200);
    expect(updateCall().sql).toBe('UPDATE patients SET phone = ? WHERE id = ?');
    expect(res.body.data.patient.id).toBe(231);
    expect(res.body.data.patient.patient_number).toBe('P-000231');
  });

  it('returns 404 for an unknown patient', async () => {
    const res = await patch({ phone: '0922334455' }, { id: 999 });
    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Patient not found.');
  });

  it.each(['abc', '0', '-1', '1.5', '99999999999'])('returns 400 for id %s', async (id) => {
    const res = await patch({ phone: '0922334455' }, { id });
    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe('id');
  });

  it.each([
    [{ full_name: null }, 'full_name'], [{ full_name: 'A' }, 'full_name'], [{ full_name: 'x'.repeat(121) }, 'full_name'],
    [{ age: 130 }, 'age'], [{ age: -1 }, 'age'], [{ age: 'abc' }, 'age'], [{ age: [] }, 'age'],
    [{ birth_date: '2099-01-01' }, 'birth_date'], [{ birth_date: '1899-01-01' }, 'birth_date'], [{ birth_date: '2026-02-30' }, 'birth_date'],
    [{ phone: '12345' }, 'phone'], [{ phone: '+++++++' }, 'phone'], [{ phone: {} }, 'phone'],
    [{ sex: 'other' }, 'sex'],
  ])('rejects %j on field %s', async (body, field) => {
    const res = await patch(body);
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.field)).toContain(field);
    expect(updateCall()).toBeUndefined();
  });

  it('returns 403 for a doctor token and 401 without a token', async () => {
    const forbidden = await patch({ phone: '0922334455' }, { role: 'doctor' });
    expect(forbidden.status).toBe(403);
    const { app } = await load();
    const anon = await request(app).patch('/api/patients/231').send({ phone: '0922334455' });
    expect(anon.status).toBe(401);
    expect(withTransaction).not.toHaveBeenCalled();
  });

  it('returns a generic 500 when the database fails', async () => {
    withTransaction.mockRejectedValue(new Error("Table 'x' doesn't exist"));
    const res = await patch({ phone: '0922334455' });
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("doesn't exist");
  });
});
