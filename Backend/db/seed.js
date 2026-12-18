import { pathToFileURL } from 'node:url';
import bcrypt from 'bcrypt';
import { env } from '../src/utils/env.js';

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

async function main() {
  const { pool } = await import('./config.js');
  try {
    const lines = await seedUsers(
      pool,
      {
        SEED_RECEPTION_PASSWORD: env.SEED_RECEPTION_PASSWORD,
        SEED_DOCTOR_PASSWORD: env.SEED_DOCTOR_PASSWORD,
      },
      env.BCRYPT_ROUNDS,
    );
    lines.forEach((line) => console.log(line));
  } finally {
    await pool.end();
  }
}

// Run only when executed as a script (npm run db:seed), not when imported by tests.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`Seed failed: ${err.message}`);
    process.exit(1);
  });
}
