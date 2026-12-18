import fs from 'node:fs/promises';
import mysql from 'mysql2/promise';
import { env } from '../src/utils/env.js';

// Applies db/schema.sql. Safe to run repeatedly (CREATE TABLE IF NOT EXISTS).
// The database named in DB_NAME must already exist.
async function main() {
  const sql = await fs.readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  const conn = await mysql.createConnection({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    multipleStatements: true,
  });
  try {
    await conn.query(sql);
    console.log('Schema applied');
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  // Code and MySQL message only: never connection details.
  console.error(`Schema failed: ${err.code ?? 'ERROR'} ${err.sqlMessage ?? err.message}`);
  process.exit(1);
});
