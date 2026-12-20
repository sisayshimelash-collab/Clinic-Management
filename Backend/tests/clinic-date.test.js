import { describe, it, expect } from 'vitest';

Object.assign(process.env, {
  PORT: '5000', NODE_ENV: 'test', CLIENT_ORIGIN: 'http://localhost:5173', DB_HOST: 'localhost',
  DB_PORT: '3306', DB_USER: 'u', DB_PASSWORD: 'p', DB_NAME: 'd', JWT_SECRET: 'test-secret-clinic',
  JWT_EXPIRES_IN: '8h', BCRYPT_ROUNDS: '4', APP_TIMEZONE: 'Africa/Addis_Ababa',
  CLINIC_NAME: 'n', CLINIC_ADDRESS: 'a', CLINIC_PHONE: 'p',
});
const { todayInClinicTz } = await import('../src/utils/clinic-date.js');

describe('todayInClinicTz (Africa/Addis_Ababa is UTC+3)', () => {
  it.each([
    ['2026-12-18T07:52:10Z', '2026-12-18'],
    ['2026-12-18T20:59:59Z', '2026-12-18'], // 23:59:59 in Addis Ababa
    ['2026-12-18T21:00:00Z', '2026-12-19'], // midnight in Addis Ababa
    ['2026-12-18T21:30:00Z', '2026-12-19'], // 00:30 the next day
    ['2026-12-31T21:00:00Z', '2027-01-01'], // year boundary
    ['2028-02-28T21:00:00Z', '2028-02-29'], // leap day
    ['2026-12-19T00:00:00Z', '2026-12-19'],
  ])('%s gives %s', (iso, expected) => {
    expect(todayInClinicTz(new Date(iso))).toBe(expected);
  });

  it('defaults to the current time', () => {
    expect(todayInClinicTz()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
