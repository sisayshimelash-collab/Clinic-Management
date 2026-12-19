import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import { body } from 'express-validator';

vi.hoisted(() => {
  Object.assign(process.env, {
    PORT: '5000', NODE_ENV: 'test', CLIENT_ORIGIN: 'http://localhost:5173', DB_HOST: 'localhost',
    DB_PORT: '3306', DB_USER: 'u', DB_PASSWORD: 'p', DB_NAME: 'd', JWT_SECRET: 'test-secret',
    JWT_EXPIRES_IN: '8h', BCRYPT_ROUNDS: '4', APP_TIMEZONE: 'Africa/Addis_Ababa',
    CLINIC_NAME: 'Test Clinic', CLINIC_ADDRESS: 'Test Street, Test City', CLINIC_PHONE: '0900000000',
  });
});
vi.mock('../db/config.js', () => ({ pool: { query: vi.fn() }, withTransaction: vi.fn() }));

// Builds a small app whose routes throw each kind of error.
async function buildApp() {
  const { asyncHandler } = await import('../src/utils/async-handler.js');
  const { sendSuccess } = await import('../src/utils/response.js');
  const { validate } = await import('../src/middleware/validation-handler.js');
  const { notFound, errorHandler } = await import('../src/middleware/error-handler.js');
  const E = await import('../src/utils/errors/index.js');

  const app = express();
  app.use(express.json({ limit: '1kb' }));
  app.get('/bad', () => { throw new E.BadRequestError('Bad input.'); });
  app.get('/unauth', () => { throw new E.UnauthorizedError('Authentication required.'); });
  app.get('/forbidden', () => { throw new E.ForbiddenError(); });
  app.get('/missing', asyncHandler(async () => { throw new E.NotFoundError('Patient not found.'); }));
  app.get('/conflict', () => { throw new E.ConflictError('Only a waiting visit can be cancelled.'); });
  app.get('/boom', () => { throw new TypeError("Cannot read properties of undefined (reading 'secret-column')"); });
  app.get('/ok', (req, res) => sendSuccess(res, { message: 'Done.', data: { n: 1 } }));
  app.get('/created', (req, res) => sendSuccess(res, { status: 201, message: 'Made.' }));
  app.post(
    '/validated',
    body('full_name').trim().isLength({ min: 2 }).withMessage('Full name is required.')
      .bail().isLength({ max: 5 }).withMessage('Full name is too long.'),
    body('age').isInt({ min: 0 }).withMessage('Age must be a number.'),
    validate,
    (req, res) => sendSuccess(res, { message: 'Valid.' }),
  );
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

describe('error classes and handler', () => {
  let app;
  beforeEach(async () => { vi.resetModules(); app = await buildApp(); });
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ['/bad', 400, 'Bad input.'],
    ['/unauth', 401, 'Authentication required.'],
    ['/forbidden', 403, 'You do not have permission to do this.'],
    ['/missing', 404, 'Patient not found.'],
    ['/conflict', 409, 'Only a waiting visit can be cancelled.'],
  ])('%s returns %i with the error envelope', async (path, status, message) => {
    const res = await request(app).get(path);
    expect(res.status).toBe(status);
    expect(res.body).toEqual({ success: false, message });
  });

  it('returns 404 "Route not found." for an unknown path', async () => {
    const res = await request(app).get('/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, message: 'Route not found.' });
  });

  it('returns 400 "Invalid JSON." for a malformed body', async () => {
    const res = await request(app).post('/validated').set('Content-Type', 'application/json').send('{"full_name": ');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ success: false, message: 'Invalid JSON.' });
  });

  it('returns 413 for a body over the limit instead of a 500', async () => {
    const res = await request(app).post('/validated').send({ full_name: 'x'.repeat(5000) });
    expect(res.status).toBe(413);
  });

  it('returns 500 with a generic message and leaks nothing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(app).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ success: false, message: 'Something went wrong.' });
    expect(JSON.stringify(res.body)).not.toContain('secret-column');
    expect(JSON.stringify(res.body)).not.toMatch(/at .*\.js|TypeError/);
  });
});

describe('validation handler', () => {
  let app;
  beforeEach(async () => { vi.resetModules(); app = await buildApp(); });

  it('returns 400 with one { field, message } per bad field', async () => {
    const res = await request(app).post('/validated').send({ full_name: '', age: 'abc' });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Validation failed.');
    expect(res.body.errors).toEqual([
      { field: 'full_name', message: 'Full name is required.' },
      { field: 'age', message: 'Age must be a number.' },
    ]);
  });

  it('lists a field only once even when several rules fail', async () => {
    const res = await request(app).post('/validated').send({ full_name: 'x', age: 1 });
    expect(res.body.errors.filter((e) => e.field === 'full_name')).toHaveLength(1);
  });

  it('lets valid input through', async () => {
    const res = await request(app).post('/validated').send({ full_name: 'Mulu', age: 34 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, message: 'Valid.', data: null });
  });
});

describe('sendSuccess and asyncHandler', () => {
  it('always returns success, message and data', async () => {
    vi.resetModules();
    const app = await buildApp();
    const ok = await request(app).get('/ok');
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ success: true, message: 'Done.', data: { n: 1 } });
    const created = await request(app).get('/created');
    expect(created.status).toBe(201);
    expect(created.body).toEqual({ success: true, message: 'Made.', data: null });
  });
});

describe('logging of unexpected errors (NFR-08)', () => {
  afterEach(() => { process.env.NODE_ENV = 'test'; vi.restoreAllMocks(); });

  it('in production logs only the error name and message, never the request or a stack', async () => {
    process.env.NODE_ENV = 'production';
    vi.resetModules();
    const app = await buildApp();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await request(app).get('/boom?search=Mulu+Alemu').set('Authorization', 'Bearer abc.def.ghi');
    expect(spy).toHaveBeenCalledTimes(1);
    const logged = spy.mock.calls[0].join(' ');
    expect(logged).toContain('TypeError');
    expect(logged).not.toMatch(/Mulu|Bearer|abc\.def|\n\s+at /);
  });
});

describe('real app wiring', () => {
  it('returns the 404 envelope for an unknown /api path', async () => {
    process.env.NODE_ENV = 'test';
    vi.resetModules();
    const { app } = await import('../index.js');
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, message: 'Route not found.' });
  });
});
