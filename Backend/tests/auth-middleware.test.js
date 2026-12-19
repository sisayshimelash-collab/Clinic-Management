import { describe, it, expect, vi, beforeAll } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const SECRET = 'test-secret-for-middleware';
vi.hoisted(() => {
  Object.assign(process.env, {
    PORT: '5000', NODE_ENV: 'test', CLIENT_ORIGIN: 'http://localhost:5173', DB_HOST: 'localhost',
    DB_PORT: '3306', DB_USER: 'u', DB_PASSWORD: 'p', DB_NAME: 'd', JWT_SECRET: 'test-secret-for-middleware',
    JWT_EXPIRES_IN: '8h', BCRYPT_ROUNDS: '4', APP_TIMEZONE: 'Africa/Addis_Ababa',
    CLINIC_NAME: 'Test Clinic', CLINIC_ADDRESS: 'Test Street, Test City', CLINIC_PHONE: '0900000000',
  });
});
vi.mock('../db/config.js', () => ({ pool: { query: vi.fn() }, withTransaction: vi.fn() }));

const { authenticate } = await import('../src/middleware/authentication.js');
const { authorize } = await import('../src/middleware/authorize.js');
const { notFound, errorHandler } = await import('../src/middleware/error-handler.js');
const { signToken } = await import('../src/utils/token.js');
const { sendSuccess } = await import('../src/utils/response.js');

const reception = { id: 1, name: 'Reception Desk', role: 'reception' };
const doctor = { id: 2, name: 'Doctor', role: 'doctor' };
const bearer = (user) => `Bearer ${signToken(user)}`;

let app;
beforeAll(() => {
  app = express();
  app.use(express.json());
  const who = (req, res) => sendSuccess(res, { message: 'ok', data: { user: req.user } });
  app.get('/any', authenticate, who);
  app.get('/reception', authenticate, authorize('reception'), who);
  app.get('/doctor', authenticate, authorize('doctor'), who);
  app.get('/both', authenticate, authorize('reception', 'doctor'), who);
  app.post('/doctor', authenticate, authorize('doctor'), who);
  app.get('/broken', authorize('doctor'), who); // wired without authenticate
  app.use(notFound);
  app.use(errorHandler);
});

describe('authenticate', () => {
  it('returns 401 "Authentication required." without a token', async () => {
    const res = await request(app).get('/any');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, message: 'Authentication required.' });
  });

  it.each([
    ['not a Bearer scheme', 'Basic dXNlcjpwYXNz'],
    ['Bearer with no token', 'Bearer'],
    ['Bearer with extra parts', 'Bearer abc def'],
    ['a bare token', 'abc.def.ghi'],
  ])('returns 401 "Authentication required." for %s', async (label, header) => {
    const res = await request(app).get('/any').set('Authorization', header);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Authentication required.');
  });

  it('accepts the Bearer scheme in any letter case', async () => {
    const res = await request(app).get('/any').set('Authorization', `bearer ${signToken(doctor)}`);
    expect(res.status).toBe(200);
  });

  it('returns 401 "Invalid or expired token." for garbage', async () => {
    const res = await request(app).get('/any').set('Authorization', 'Bearer not-a-jwt');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, message: 'Invalid or expired token.' });
  });

  it('rejects a token signed with another secret', async () => {
    const forged = jwt.sign({ sub: '2', role: 'doctor', name: 'Doctor' }, 'some-other-secret');
    const res = await request(app).get('/any').set('Authorization', `Bearer ${forged}`);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid or expired token.');
  });

  it('rejects an expired token', async () => {
    const expired = jwt.sign({ sub: '2', role: 'doctor', name: 'Doctor' }, SECRET, { expiresIn: '-1s' });
    const res = await request(app).get('/any').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid or expired token.');
  });

  it('rejects an unsigned token ("alg": "none") and a token using another algorithm', async () => {
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const none = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: '2', role: 'doctor', name: 'x' })}.`;
    const hs512 = jwt.sign({ sub: '2', role: 'doctor', name: 'x' }, SECRET, { algorithm: 'HS512' });
    for (const token of [none, hs512]) {
      const res = await request(app).get('/any').set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(401);
    }
  });

  it('rejects a correctly signed token with an unknown role or a bad subject', async () => {
    for (const claims of [
      { sub: '2', role: 'admin', name: 'x' },
      { sub: 'abc', role: 'doctor', name: 'x' },
      { role: 'doctor', name: 'x' },
    ]) {
      const token = jwt.sign(claims, SECRET);
      const res = await request(app).get('/any').set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(401);
    }
  });

  it('sets req.user from the token claims, with a numeric id and no password hash', async () => {
    const res = await request(app).get('/any').set('Authorization', bearer(doctor));
    expect(res.status).toBe(200);
    expect(res.body.data.user).toEqual({ id: 2, role: 'doctor', name: 'Doctor' });
    expect(JSON.stringify(res.body)).not.toContain('password');
  });
});

describe('authorize', () => {
  it('returns 403 for a reception token on a doctor-only route', async () => {
    const res = await request(app).get('/doctor').set('Authorization', bearer(reception));
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ success: false, message: 'You do not have permission to do this.' });
  });

  it('returns 403 for a doctor token on a reception-only route', async () => {
    const res = await request(app).get('/reception').set('Authorization', bearer(doctor));
    expect(res.status).toBe(403);
  });

  it('lets the right role through, and lets either role through when both are listed', async () => {
    expect((await request(app).get('/reception').set('Authorization', bearer(reception))).status).toBe(200);
    expect((await request(app).get('/doctor').set('Authorization', bearer(doctor))).status).toBe(200);
    expect((await request(app).get('/both').set('Authorization', bearer(reception))).status).toBe(200);
    expect((await request(app).get('/both').set('Authorization', bearer(doctor))).status).toBe(200);
  });

  it('checks the token before the role: no token on a doctor route is 401, not 403', async () => {
    const res = await request(app).get('/doctor');
    expect(res.status).toBe(401);
  });

  it('ignores a role sent in the body, the query or a header (NFR-06)', async () => {
    const res = await request(app)
      .post('/doctor?role=doctor')
      .set('Authorization', bearer(reception))
      .set('X-Role', 'doctor')
      .send({ role: 'doctor', user: { role: 'doctor' } });
    expect(res.status).toBe(403);
  });

  it('is a 500, not a silent pass, when a route forgets authenticate', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(app).get('/broken');
    expect(res.status).toBe(500);
    expect(res.body.message).toBe('Something went wrong.');
  });
});
