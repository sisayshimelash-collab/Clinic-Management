import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

vi.hoisted(() => {
  Object.assign(process.env, {
    PORT: '5000',
    NODE_ENV: 'test',
    CLIENT_ORIGIN: 'http://localhost:5173',
    DB_HOST: 'localhost',
    DB_PORT: '3306',
    DB_USER: 'u',
    DB_PASSWORD: 'p',
    DB_NAME: 'd',
    JWT_SECRET: 'test-secret',
    JWT_EXPIRES_IN: '8h',
    BCRYPT_ROUNDS: '4',
    APP_TIMEZONE: 'Africa/Addis_Ababa',
    CLINIC_NAME: 'Test Clinic', CLINIC_ADDRESS: 'Test Street, Test City', CLINIC_PHONE: '0900000000',
  });
});

vi.mock('../db/config.js', () => ({
  pool: { query: vi.fn() },
  withTransaction: vi.fn(),
}));

const { app, server } = await import('../index.js');
const { pool } = await import('../db/config.js');

describe('GET /health', () => {
  beforeEach(() => {
    pool.query.mockReset();
  });

  it('returns 200 when the database answers', async () => {
    pool.query.mockResolvedValue([[{ 1: 1 }]]);
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      message: 'OK',
      data: { status: 'ok', database: 'up' },
    });
  });

  it('returns 503 without leaking details when the database fails', async () => {
    pool.query.mockRejectedValue(new Error("connect ECONNREFUSED secret-host:3306"));
    const res = await request(app).get('/health');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ success: false, message: 'Database unavailable' });
    expect(JSON.stringify(res.body)).not.toContain('secret-host');
  });

  it('exports an http server that is not listening under NODE_ENV=test', () => {
    expect(server.listening).toBe(false);
  });
});
