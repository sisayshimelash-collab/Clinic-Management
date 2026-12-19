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
vi.mock('../db/config.js', () => ({ pool: { query: vi.fn() }, withTransaction: vi.fn() }));

async function load() {
  vi.resetModules();
  const { app } = await import('../index.js');
  const { signToken } = await import('../src/utils/token.js');
  return { app, signToken };
}

describe('GET /api/clinic', () => {
  beforeEach(() => { Object.assign(process.env, BASE_ENV); });

  it('returns the three values exactly as set in the environment', async () => {
    const { app, signToken } = await load();
    const token = signToken({ id: 1, name: 'Reception Desk', role: 'reception' });
    const res = await request(app).get('/api/clinic').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      message: 'Clinic info.',
      data: { clinic: {
        name: 'Wollo Shine Dermatology Center',
        address: 'Dessie, near the bus station and Total gas station',
        phone: '0943202300',
      } },
    });
  });

  it('works for a doctor token as well', async () => {
    const { app, signToken } = await load();
    const token = signToken({ id: 2, name: 'Doctor', role: 'doctor' });
    const res = await request(app).get('/api/clinic').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
  });

  it('returns 401 without a token', async () => {
    const { app } = await load();
    const res = await request(app).get('/api/clinic');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, message: 'Authentication required.' });
  });

  it('follows the environment: nothing is hard-coded', async () => {
    process.env.CLINIC_NAME = 'Another Clinic';
    process.env.CLINIC_PHONE = '0911000000';
    const { app, signToken } = await load();
    const token = signToken({ id: 2, name: 'Doctor', role: 'doctor' });
    const res = await request(app).get('/api/clinic').set('Authorization', `Bearer ${token}`);
    expect(res.body.data.clinic.name).toBe('Another Clinic');
    expect(res.body.data.clinic.phone).toBe('0911000000');
  });
});
