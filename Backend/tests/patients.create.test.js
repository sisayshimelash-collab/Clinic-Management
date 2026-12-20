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

const stored = (input) => ({
  id: 231, full_name: input.full_name, phone: input.phone ?? null, birth_date: input.birth_date ?? null,
  age: input.age ?? null, sex: input.sex ?? null, created_at: new Date('2026-12-18T07:40:12.000Z'),
});

// INSERT answers with the new id; the read-back SELECT answers with the stored row.
function mockInsert(rowFor = stored) {
  let inserted;
  query.mockImplementation(async (sql, params) => {
    if (sql.startsWith('INSERT')) {
      const [full_name, phone, birth_date, age, sex] = params;
      inserted = { full_name, phone, birth_date, age, sex };
      return [{ insertId: 231 }];
    }
    return [[rowFor(inserted)]];
  });
}

const dayFromNow = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

async function post(body, role = 'reception') {
  const { app, token } = await load();
  return request(app).post('/api/patients').set('Authorization', `Bearer ${token(role)}`).send(body);
}

describe('POST /api/patients', () => {
  beforeEach(() => {
    Object.assign(process.env, BASE_ENV);
    query.mockReset();
    mockInsert();
  });

  it('creates a patient from a name and an age', async () => {
    const res = await post({ full_name: 'Mulu Alemu', age: 34, phone: '0911223344', sex: 'female' });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      success: true,
      message: 'Patient registered.',
      data: { patient: {
        id: 231, patient_number: 'P-000231', full_name: 'Mulu Alemu', phone: '0911223344',
        birth_date: null, age: 34, sex: 'female', created_at: '2026-12-18T07:40:12.000Z',
      } },
    });
    const [, params] = query.mock.calls[0];
    expect(params).toEqual(['Mulu Alemu', '0911223344', null, 34, 'female']);
  });

  it('creates a patient from a name and a birth date only', async () => {
    const res = await post({ full_name: 'Abebe Kebede', birth_date: '1990-05-17' });
    expect(res.status).toBe(201);
    expect(res.body.data.patient).toMatchObject({ birth_date: '1990-05-17', age: null, phone: null, sex: null });
  });

  it('keeps both age and birth date exactly as entered', async () => {
    const res = await post({ full_name: 'Abebe Kebede', age: 40, birth_date: '1990-05-17' });
    expect(res.status).toBe(201);
    expect(query.mock.calls[0][1]).toEqual(['Abebe Kebede', null, '1990-05-17', 40, null]);
  });

  it('accepts age 0 and age 120', async () => {
    expect((await post({ full_name: 'Baby Girl', age: 0 })).status).toBe(201);
    expect((await post({ full_name: 'Old Man', age: 120 })).status).toBe(201);
    expect(query.mock.calls[0][1][3]).toBe(0);
  });

  it('trims the name', async () => {
    await post({ full_name: '  Mulu Alemu  ', age: 34 });
    expect(query.mock.calls[0][1][0]).toBe('Mulu Alemu');
  });

  it('returns 400 on field age when neither age nor birth date is given', async () => {
    const res = await post({ full_name: 'Mulu Alemu' });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Validation failed.');
    expect(res.body.errors).toEqual([{ field: 'age', message: 'Enter an age or a birth date.' }]);
    expect(query).not.toHaveBeenCalled();
  });

  it('treats null and empty values as not given', async () => {
    const res = await post({ full_name: 'Mulu Alemu', age: null, birth_date: '' });
    expect(res.status).toBe(400);
    expect(res.body.errors[0]).toEqual({ field: 'age', message: 'Enter an age or a birth date.' });
  });

  it.each([130, 121, -1, 34.5, 'abc', true, []])('rejects age %j', async (age) => {
    const res = await post({ full_name: 'Mulu Alemu', age, birth_date: '1990-05-17' });
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.field)).toContain('age');
    expect(query).not.toHaveBeenCalled();
  });

  it.each([
    ['a future date', () => dayFromNow(2)],
    ['before 1900', () => '1899-12-31'],
    ['not a real date', () => '2026-02-30'],
    ['wrong format', () => '17/05/1990'],
    ['not a string', () => 19900517],
  ])('rejects a birth date that is %s', async (_label, make) => {
    const res = await post({ full_name: 'Mulu Alemu', age: 34, birth_date: make() });
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.field)).toContain('birth_date');
  });

  it("accepts today's date as a birth date", async () => {
    const res = await post({ full_name: 'New Born', birth_date: dayFromNow(0) });
    expect([201, 400]).toContain(res.status);
    if (res.status === 400) throw new Error('Clinic date is one day ahead of UTC; adjust the test');
  });

  it.each([['A'], [''], ['x'.repeat(121)], [42], [undefined]])('rejects full_name %j', async (full_name) => {
    const res = await post({ full_name, age: 34 });
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.field)).toContain('full_name');
  });

  it.each([
    ['0911 22 33 44', '0911223344'],
    ['0911-22-33-44', '0911223344'],
    ['+251 911 223 344', '+251911223344'],
  ])('stores phone %s as %s', async (phone, expected) => {
    const res = await post({ full_name: 'Mulu Alemu', age: 34, phone });
    expect(res.status).toBe(201);
    expect(query.mock.calls[0][1][1]).toBe(expected);
    expect(res.body.data.patient.phone).toBe(expected);
  });

  it('stores an empty phone as NULL', async () => {
    const res = await post({ full_name: 'Mulu Alemu', age: 34, phone: '' });
    expect(res.status).toBe(201);
    expect(query.mock.calls[0][1][1]).toBeNull();
  });

  it.each(['12345', 'abcdefghij', '0911+223344', '          ', '+++++++', '1'.repeat(21), 911223344911223344])(
    'rejects phone %j', async (phone) => {
      const res = await post({ full_name: 'Mulu Alemu', age: 34, phone });
      expect(res.status).toBe(400);
      expect(res.body.errors.map((e) => e.field)).toContain('phone');
    },
  );

  it('allows two patients with the same phone', async () => {
    expect((await post({ full_name: 'Mother One', age: 60, phone: '0911223344' })).status).toBe(201);
    expect((await post({ full_name: 'Child One', age: 8, phone: '0911223344' })).status).toBe(201);
  });

  it.each(['other', 'F', 5])('rejects sex %j', async (sex) => {
    const res = await post({ full_name: 'Mulu Alemu', age: 34, sex });
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.field)).toContain('sex');
  });

  it('ignores fields it does not know (no mass assignment)', async () => {
    const res = await post({ full_name: 'Mulu Alemu', age: 34, id: 999, created_at: '2000-01-01', role: 'doctor', diagnosis: 'x' });
    expect(res.status).toBe(201);
    const [sql, params] = query.mock.calls[0];
    expect(sql).toBe('INSERT INTO patients (full_name, phone, birth_date, age, sex) VALUES (?, ?, ?, ?, ?)');
    expect(params).toHaveLength(5);
    expect(res.body.data.patient.id).toBe(231);
  });

  it('returns 403 for a doctor token', async () => {
    const res = await post({ full_name: 'Mulu Alemu', age: 34 }, 'doctor');
    expect(res.status).toBe(403);
    expect(res.body.message).toBe('You do not have permission to do this.');
    expect(query).not.toHaveBeenCalled();
  });

  it('returns 401 without a token', async () => {
    const { app } = await load();
    const res = await request(app).post('/api/patients').send({ full_name: 'Mulu Alemu', age: 34 });
    expect(res.status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });

  it('returns a generic 500 when the database fails', async () => {
    query.mockReset();
    query.mockRejectedValue(new Error("Table 'x' doesn't exist"));
    const res = await post({ full_name: 'Mulu Alemu', age: 34 });
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("doesn't exist");
  });
});
