import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { readDbConfig, isSafeDbName, parseSchema, explainError, supportsCheckConstraints } from '../db/setup.js';

const CFG = { host: 'localhost', port: 3306, user: 'clinic_admin', password: 'sup3r-secret', database: 'clinic_queue' };

describe('readDbConfig', () => {
  it('reads the DB_* keys and applies host and port defaults', () => {
    expect(readDbConfig({ DB_USER: 'u', DB_PASSWORD: 'p', DB_NAME: 'clinic_queue' }))
      .toEqual({ host: 'localhost', port: 3306, user: 'u', password: 'p', database: 'clinic_queue' });
  });

  it('allows an empty password but not a missing one', () => {
    expect(readDbConfig({ DB_USER: 'u', DB_PASSWORD: '', DB_NAME: 'd' }).password).toBe('');
    expect(() => readDbConfig({ DB_USER: 'u', DB_NAME: 'd' })).toThrow('DB_PASSWORD');
  });

  it('names every missing key and never needs the other .env keys', () => {
    expect(() => readDbConfig({ DB_PASSWORD: 'p' })).toThrow('DB_USER, DB_NAME');
  });

  it('rejects an unsafe database name (it is used in CREATE DATABASE)', () => {
    expect(isSafeDbName('clinic_queue')).toBe(true);
    expect(isSafeDbName('x`; DROP DATABASE y; --')).toBe(false);
    expect(() => readDbConfig({ DB_USER: 'u', DB_PASSWORD: 'p', DB_NAME: 'a-b' })).toThrow('DB_NAME');
  });
});

describe('parseSchema (schema.sql is the source of truth)', () => {
  const schema = parseSchema(fs.readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));

  it('finds the nine tables, three checks and thirteen foreign keys', () => {
    expect(schema.tables).toHaveLength(9);
    expect(schema.checks.sort()).toEqual(['chk_patients_age', 'chk_patients_birth_or_age', 'chk_pay_amount']);
    expect(schema.foreignKeys).toBe(13);
  });
});

describe('supportsCheckConstraints', () => {
  it.each([
    ['8.0.16', true], ['8.4.2', true], ['9.0.0', true], ['8.0.15', false], ['5.7.44', false],
    ['10.11.19-MariaDB', true], ['10.2.1-MariaDB', true], ['10.1.48-MariaDB', false], ['11.4.2-MariaDB', true],
  ])('%s -> %s', (version, expected) => {
    expect(supportsCheckConstraints(version)).toBe(expected);
  });
});

describe('explainError', () => {
  it('explains a refused login without ever printing the password', () => {
    const text = explainError({ code: 'ER_ACCESS_DENIED_ERROR' }, CFG).join('\n');
    expect(text).toContain('clinic_admin');
    expect(text).toContain('localhost');
    expect(text).not.toContain('sup3r-secret');
  });

  it('explains a stopped server and a missing database', () => {
    expect(explainError({ code: 'ECONNREFUSED' }, CFG).join(' ')).toContain('localhost:3306');
    expect(explainError({ code: 'ER_BAD_DB_ERROR' }, CFG).join(' ')).toContain('CREATE DATABASE clinic_queue');
  });

  it('returns no hint for an unknown error', () => {
    expect(explainError({ code: 'SOMETHING_ELSE' }, CFG)).toEqual([]);
  });
});
