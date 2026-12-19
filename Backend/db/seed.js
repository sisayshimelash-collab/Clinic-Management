import { pathToFileURL } from 'node:url';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import { readDbConfig } from './setup.js';

export const SEED_USERS = [
  { name: 'Reception Desk', username: 'reception1', role: 'reception', passwordVar: 'SEED_RECEPTION_PASSWORD' },
  { name: 'Doctor', username: 'doctor1', role: 'doctor', passwordVar: 'SEED_DOCTOR_PASSWORD' },
];

export const MIN_PASSWORD_LENGTH = 8;

// Throws (naming the variable, never its value) unless every seed password is set and long enough.
export function validateSeedPasswords(passwords) {
  for (const { passwordVar } of SEED_USERS) {
    const value = passwords[passwordVar];
    if (typeof value !== 'string' || value.length < MIN_PASSWORD_LENGTH) {
      throw new Error(`${passwordVar} must be set to at least ${MIN_PASSWORD_LENGTH} characters`);
    }
  }
}

// Creates the users that do not exist yet. Existing users are never changed.
// Returns one line per user, for example "created doctor1" or "skipped doctor1".
export async function seedUsers(db, passwords, rounds) {
  validateSeedPasswords(passwords);
  const results = [];
  for (const user of SEED_USERS) {
    const [rows] = await db.query('SELECT id FROM users WHERE username = ?', [user.username]);
    if (rows.length > 0) {
      results.push(`skipped ${user.username}`);
      continue;
    }
    const hash = await bcrypt.hash(passwords[user.passwordVar], rounds);
    await db.query(
      'INSERT INTO users (name, username, password_hash, role) VALUES (?, ?, ?, ?)',
      [user.name, user.username, hash, user.role],
    );
    results.push(`created ${user.username}`);
  }
  return results;
}

// Needs only the DB_* keys, the two SEED_* passwords and (optionally) BCRYPT_ROUNDS from .env,
// so it works before the rest of .env (PORT, CLIENT_ORIGIN, ...) is filled in.
async function main() {
  dotenv.config({ quiet: true });
  const cfg = readDbConfig(process.env);
  const rounds = Number(process.env.BCRYPT_ROUNDS || 10);
  const db = await mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: cfg.database,
  });
  try {
    const lines = await seedUsers(
      db,
      {
        SEED_RECEPTION_PASSWORD: process.env.SEED_RECEPTION_PASSWORD,
        SEED_DOCTOR_PASSWORD: process.env.SEED_DOCTOR_PASSWORD,
      },
      rounds,
    );
    lines.forEach((line) => console.log(line));
  } finally {
    await db.end();
  }
}

// Run only when executed as a script (npm run db:seed), not when imported by tests.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`Seed failed: ${err.message}`);
    process.exit(1);
  });
}
