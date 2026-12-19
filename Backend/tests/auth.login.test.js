import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

vi.hoisted(() => {
  Object.assign(process.env, {
    PORT: '5000', NODE_ENV: 'test', CLIENT_ORIGIN: 'http://localhost:5173', DB_HOST: 'localhost',
    DB_PORT: '3306', DB_USER: 'u', DB_PASSWORD: 'p', DB_NAME: 'd', JWT_SECRET: 'test-secret-for-login',
    JWT_EXPIRES_IN: '8h', BCRYPT_ROUNDS: '4', APP_TIMEZONE: 'Africa/Addis_Ababa',
    CLINIC_NAME: 'Test Clinic', CLINIC_ADDRESS: 'Test Street, Test City', CLINIC_PHONE: '0900000000',
  });
});
vi.mock('../db/config.js', () => ({ pool: { query: vi.fn() }, withTransaction: vi.fn() }));

const { app } = await import('../index.js');
const { pool } = await import('../db/config.js');

const RECEPTION_PASSWORD = 'reception-pass-1';
const DOCTOR_PASSWORD = 'doctor-pass-1';
let users;

beforeEach(async () => {
  users = [
    { id: 1, name: 'Reception Desk', username: 'reception1', role: 'reception', password_hash: await bcrypt.hash(RECEPTION_PASSWORD, 4) },
    { id: 2, name: 'Doctor', username: 'doctor1', role: 'doctor', password_hash: await bcrypt.hash(DOCTOR_PASSWORD, 4) },
  ];
  pool.query.mockReset();
  pool.query.mockImplementation(async (sql, params) => [users.filter((u) => u.username === params[0])]);
});
afterEach(() => vi.restoreAllMocks());

const login = (body) => request(app).post('/api/auth/login').send(body);

describe('POST /api/auth/login', () => {
  it('logs in reception1 and returns the reception role', async () => {
    const res = await login({ username: 'reception1', password: RECEPTION_PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe('Logged in.');
    expect(res.body.data.user).toEqual({ id: 1, name: 'Reception Desk', username: 'reception1', role: 'reception' });
    expect(typeof res.body.data.token).toBe('string');
  });

  it('logs in doctor1 and returns the doctor role', async () => {
    const res = await login({ username: 'doctor1', password: DOCTOR_PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe('doctor');
  });

  it('gives a token with sub, role, name, iat and an exp 8 hours later', async () => {
    const res = await login({ username: 'doctor1', password: DOCTOR_PASSWORD });
    const payload = jwt.verify(res.body.data.token, 'test-secret-for-login', { algorithms: ['HS256'] });
    expect(payload).toMatchObject({ sub: '2', role: 'doctor', name: 'Doctor' });
    expect(payload.exp - payload.iat).toBe(8 * 60 * 60);
  });

  it('returns 401 with the identical message for a wrong password and an unknown user', async () => {
    const wrongPassword = await login({ username: 'doctor1', password: 'nope-nope' });
    const unknownUser = await login({ username: 'ghost', password: 'whatever-1' });
    expect(wrongPassword.status).toBe(401);
    expect(unknownUser.status).toBe(401);
    expect(wrongPassword.body).toEqual({ success: false, message: 'Wrong username or password.' });
    expect(unknownUser.body).toEqual(wrongPassword.body);
  });

  it('still runs a bcrypt comparison when the user does not exist (no timing hint)', async () => {
    const spy = vi.spyOn(bcrypt, 'compare');
    await login({ username: 'ghost', password: 'whatever-1' });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('returns 400 with per-field errors for missing or empty fields', async () => {
    const res = await login({ username: '', password: '' });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Validation failed.');
    expect(res.body.errors.map((e) => e.field).sort()).toEqual(['password', 'username']);
    const none = await login({});
    expect(none.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it('rejects non-string values instead of passing them to the query', async () => {
    const res = await login({ username: { $ne: '' }, password: ['x'] });
    expect(res.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it('trims the username and queries with a placeholder, never string concatenation', async () => {
    await login({ username: '  doctor1  ', password: DOCTOR_PASSWORD });
    const [sql, params] = pool.query.mock.calls[0];
    expect(sql).toContain('WHERE username = ?');
    expect(sql).not.toContain('doctor1');
    expect(params).toEqual(['doctor1']);
  });

  it('never exposes password_hash or the password', async () => {
    const res = await login({ username: 'reception1', password: RECEPTION_PASSWORD });
    const text = JSON.stringify(res.body);
    expect(text).not.toContain('password_hash');
    expect(text).not.toContain(RECEPTION_PASSWORD);
    expect(text).not.toContain('$2b$');
  });

  it('takes the role from the database, never from the request body', async () => {
    const res = await login({ username: 'reception1', password: RECEPTION_PASSWORD, role: 'doctor' });
    expect(res.body.data.user.role).toBe('reception');
    expect(jwt.decode(res.body.data.token).role).toBe('reception');
  });

  it('returns 500 with a generic message when the database fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    pool.query.mockRejectedValue(new Error('connect ECONNREFUSED db-host'));
    const res = await login({ username: 'doctor1', password: DOCTOR_PASSWORD });
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('db-host');
  });
});
