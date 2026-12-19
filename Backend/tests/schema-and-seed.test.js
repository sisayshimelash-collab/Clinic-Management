import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';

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

const { seedUsers, validateSeedPasswords } = await import('../db/seed.js');

const GOOD = { SEED_RECEPTION_PASSWORD: 'reception-pass-1', SEED_DOCTOR_PASSWORD: 'doctor-pass-1' };

// A fake db: `existing` is the set of usernames already in the table.
function fakeDb(existing = []) {
  const inserts = [];
  return {
    inserts,
    query: vi.fn(async (sql, params) => {
      if (sql.startsWith('SELECT')) return [existing.includes(params[0]) ? [{ id: 1 }] : []];
      inserts.push(params);
      return [{ affectedRows: 1 }];
    }),
  };
}

describe('schema.sql (static checks; the SQL itself is run by `npm run db:schema`)', () => {
  const sql = fs.readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8');

  it('defines exactly nine tables, each guarded by IF NOT EXISTS', () => {
    expect(sql.match(/CREATE TABLE/g)).toHaveLength(9);
    expect(sql.match(/CREATE TABLE IF NOT EXISTS/g)).toHaveLength(9);
    for (const table of ['users', 'patients', 'visits', 'patient_medical_info', 'visit_notes',
      'prescriptions', 'lab_results', 'attachments', 'payments']) {
      expect(sql).toContain(`CREATE TABLE IF NOT EXISTS ${table} (`);
    }
  });

  it('never creates or drops a database or table', () => {
    expect(sql).not.toMatch(/CREATE DATABASE|DROP\s+(TABLE|DATABASE)/i);
  });

  it('has the queue-number unique key and the check constraints', () => {
    expect(sql).toContain('UNIQUE KEY uq_visits_date_queue (visit_date, queue_number)');
    expect(sql).toContain('CHECK (birth_date IS NOT NULL OR age IS NOT NULL)');
    expect(sql).toContain('CHECK (age IS NULL OR age <= 120)');
    expect(sql).toContain('CHECK (amount > 0)');
    expect(sql).toContain("UNIQUE KEY uq_users_username (username)");
  });

  it('leaves visits.notes out and keeps the prescription print columns', () => {
    const visits = sql.slice(sql.indexOf('CREATE TABLE IF NOT EXISTS visits'), sql.indexOf('CREATE TABLE IF NOT EXISTS patient_medical_info'));
    expect(visits).not.toMatch(/\bnotes\b/);
    expect(visits).toContain('rx_sent_at');
    expect(visits).toContain('rx_printed_at');
  });

  it('creates parent tables before the tables that reference them', () => {
    const at = (t) => sql.indexOf(`CREATE TABLE IF NOT EXISTS ${t} (`);
    expect(at('users')).toBeLessThan(at('visits'));
    expect(at('patients')).toBeLessThan(at('visits'));
    expect(at('visits')).toBeLessThan(at('prescriptions'));
    expect(at('lab_results')).toBeLessThan(at('attachments'));
  });
});

describe('seed', () => {
  it('rejects a missing or short password, naming only the variable', () => {
    expect(() => validateSeedPasswords({ SEED_RECEPTION_PASSWORD: 'short' , SEED_DOCTOR_PASSWORD: 'long-enough-1' }))
      .toThrow('SEED_RECEPTION_PASSWORD must be set to at least 8 characters');
    let message = '';
    try { validateSeedPasswords({ SEED_RECEPTION_PASSWORD: 'long-enough-1' }); } catch (e) { message = e.message; }
    expect(message).toContain('SEED_DOCTOR_PASSWORD');
    expect(message).not.toContain('long-enough-1');
  });

  it('creates nothing when a password is invalid', async () => {
    const db = fakeDb();
    await expect(seedUsers(db, { ...GOOD, SEED_DOCTOR_PASSWORD: 'x' }, 4)).rejects.toThrow('SEED_DOCTOR_PASSWORD');
    expect(db.query).not.toHaveBeenCalled();
  });

  it('creates both users with bcrypt hashes and never stores a plain password', async () => {
    const db = fakeDb();
    const lines = await seedUsers(db, GOOD, 4);
    expect(lines).toEqual(['created reception1', 'created doctor1']);
    expect(db.inserts).toHaveLength(2);
    const [recep, doctor] = db.inserts;
    expect(recep[1]).toBe('reception1'); expect(recep[3]).toBe('reception');
    expect(doctor[1]).toBe('doctor1');   expect(doctor[3]).toBe('doctor');
    for (const row of db.inserts) {
      expect(row[2]).toMatch(/^\$2b\$/);
      expect(row).not.toContain(GOOD.SEED_RECEPTION_PASSWORD);
      expect(row).not.toContain(GOOD.SEED_DOCTOR_PASSWORD);
    }
    expect(lines.join('\n')).not.toMatch(/pass|\$2b\$/);
  });

  it('skips users that already exist and does not touch their password', async () => {
    const db = fakeDb(['reception1', 'doctor1']);
    const lines = await seedUsers(db, GOOD, 4);
    expect(lines).toEqual(['skipped reception1', 'skipped doctor1']);
    expect(db.inserts).toHaveLength(0);
  });

  it('creates only the missing user', async () => {
    const db = fakeDb(['reception1']);
    expect(await seedUsers(db, GOOD, 4)).toEqual(['skipped reception1', 'created doctor1']);
  });
});
