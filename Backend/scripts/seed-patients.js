// Development only: fills the patients table with fake rows to test search speed.
//   node scripts/seed-patients.js --count 50000
//   node scripts/seed-patients.js --remove     (deletes fake rows that have no visits)
// Fake rows have a phone number starting with 0999 so they can be told apart.
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import { readDbConfig } from '../db/setup.js';

dotenv.config({ quiet: true });

const BATCH = 1000;
const FIRST = ['Abebe', 'Mulu', 'Selam', 'Kebede', 'Tigist', 'Dawit', 'Hana', 'Yonas', 'Almaz', 'Bekele', 'Meron', 'Tesfaye', 'Sara', 'Girma', 'Helen', 'Mesfin'];
const LAST = ['Alemu', 'Tadesse', 'Worku', 'Haile', 'Bogale', 'Assefa', 'Mekonnen', 'Desta', 'Abate', 'Negash', 'Tola', 'Gebre'];

function pick(list, n) {
  return list[n % list.length];
}

function parseArgs(argv) {
  const remove = argv.includes('--remove');
  const i = argv.indexOf('--count');
  const count = i === -1 ? 0 : Number(argv[i + 1]);
  if (!remove && (!Number.isInteger(count) || count < 1 || count > 1_000_000)) {
    throw new Error('Usage: node scripts/seed-patients.js --count <1 to 1000000> | --remove');
  }
  return { remove, count };
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run when NODE_ENV=production.');
  }
  const { remove, count } = parseArgs(process.argv.slice(2));
  const db = await mysql.createConnection(readDbConfig(process.env));
  try {
    if (remove) {
      const [result] = await db.query(
        `DELETE FROM patients WHERE phone LIKE '0999%'
           AND NOT EXISTS (SELECT 1 FROM visits v WHERE v.patient_id = patients.id)`,
      );
      console.log(`Removed ${result.affectedRows} fake patients.`);
      const [[left]] = await db.query('SELECT COUNT(*) AS n FROM patients');
      if (left.n === 0) {
        // Keep the first real patient at P-000001.
        await db.query('ALTER TABLE patients AUTO_INCREMENT = 1');
        console.log('Table is empty: patient numbers start again at P-000001.');
      }
      return;
    }
    for (let done = 0; done < count; done += BATCH) {
      const size = Math.min(BATCH, count - done);
      const rows = [];
      for (let k = 0; k < size; k += 1) {
        const n = done + k;
        const name = `${pick(FIRST, n * 7)} ${pick(LAST, n * 3 + 1)} ${pick(FIRST, n)}`;
        const phone = `0999${String(n % 1_000_000).padStart(6, '0')}`;
        rows.push([name, phone, 18 + (n % 70), n % 2 === 0 ? 'female' : 'male']);
      }
      await db.query('INSERT INTO patients (full_name, phone, age, sex) VALUES ?', [rows]);
    }
    console.log(`Inserted ${count} fake patients.`);
  } finally {
    await db.end();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
