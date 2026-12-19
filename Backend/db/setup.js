// Database setup: connect, create the database if needed, create all tables, verify.
//
//   npm run db:setup     full run (safe to repeat: nothing is dropped or overwritten)
//   npm run db:check     only test the connection and login
//
// Reads DB_HOST, DB_PORT, DB_USER, DB_PASSWORD and DB_NAME from Backend/.env. Other keys are not needed,
// so this runs even while the rest of .env is incomplete. The password is never printed.
import fs from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';

// ---------- pure helpers (unit tested) ----------

export function readDbConfig(source) {
  const missing = ['DB_USER', 'DB_NAME'].filter((key) => !source[key]);
  if (source.DB_PASSWORD === undefined) missing.push('DB_PASSWORD');
  if (missing.length > 0) {
    throw new Error(`Missing in .env: ${missing.join(', ')}`);
  }
  const port = Number(source.DB_PORT || 3306);
  if (!Number.isInteger(port) || port <= 0) throw new Error('DB_PORT must be a whole number');
  if (!isSafeDbName(source.DB_NAME)) {
    throw new Error('DB_NAME may contain only letters, digits and underscores (max 64 characters)');
  }
  return {
    host: source.DB_HOST || 'localhost',
    port,
    user: source.DB_USER,
    password: source.DB_PASSWORD,
    database: source.DB_NAME,
  };
}

export function isSafeDbName(name) {
  return /^[A-Za-z0-9_]{1,64}$/.test(name);
}

// What schema.sql promises, so the verification step can compare against the real database.
export function parseSchema(sql) {
  return {
    tables: [...sql.matchAll(/CREATE TABLE IF NOT EXISTS (\w+) \(/g)].map((m) => m[1]),
    checks: [...sql.matchAll(/CONSTRAINT (chk_\w+) CHECK/g)].map((m) => m[1]),
    foreignKeys: (sql.match(/FOREIGN KEY/g) || []).length,
  };
}

// CHECK constraints are enforced from MySQL 8.0.16 and from MariaDB 10.2.1.
export function supportsCheckConstraints(version) {
  const [major, minor, patch] = version.split(/[.-]/).map(Number);
  if (/mariadb/i.test(version)) {
    return major > 10 || (major === 10 && (minor > 2 || (minor === 2 && patch >= 1)));
  }
  return major > 8 || (major === 8 && (minor > 0 || patch >= 16));
}

// Plain-language hints for the common failures. Never includes the password.
export function explainError(err, cfg) {
  const where = `${cfg.host}:${cfg.port}`;
  switch (err.code) {
    case 'ECONNREFUSED':
      return [`Nothing is listening at ${where}. Start MySQL (for example: sudo systemctl start mysql), or fix DB_HOST / DB_PORT.`];
    case 'ENOTFOUND':
      return [`The host name "${cfg.host}" cannot be found. Check DB_HOST.`];
    case 'ETIMEDOUT':
      return [`Connecting to ${where} timed out. Check DB_HOST / DB_PORT and any firewall.`];
    case 'ER_ACCESS_DENIED_ERROR':
      return [
        `MySQL refused the login for user "${cfg.user}" from host "${cfg.host}". Check, as a MySQL admin:`,
        `  1. The user exists for that host:  SELECT user, host FROM mysql.user WHERE user = '${cfg.user}';`,
        `     ('${cfg.user}'@'%' does not cover 'localhost' sockets in every setup; create '${cfg.user}'@'localhost' if it is missing)`,
        '  2. The password in .env is the one the user was created with (ALTER USER ... IDENTIFIED BY ...).',
      ];
    case 'ER_BAD_DB_ERROR':
      return [`The database "${cfg.database}" does not exist and this user may not create it. As a MySQL admin run: CREATE DATABASE ${cfg.database} CHARACTER SET utf8mb4;`];
    case 'ER_DBACCESS_DENIED_ERROR':
    case 'ER_SPECIFIC_ACCESS_DENIED_ERROR':
    case 'ER_TABLEACCESS_DENIED_ERROR':
      return [`User "${cfg.user}" lacks a privilege. As a MySQL admin run: GRANT ALL PRIVILEGES ON ${cfg.database}.* TO '${cfg.user}'@'${cfg.host === '127.0.0.1' ? '127.0.0.1' : 'localhost'}';`];
    default:
      return [];
  }
}

// ---------- the script ----------

const out = {
  ok: (text) => console.log(`  [ ok ] ${text}`),
  fail: (text) => console.log(`  [FAIL] ${text}`),
  info: (text) => console.log(`         ${text}`),
};

async function connect(cfg, withDatabase, multiple = false) {
  return mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    ...(withDatabase ? { database: cfg.database } : {}),
    multipleStatements: multiple,
  });
}

function fail(err, cfg, step) {
  out.fail(`${step}: ${err.code ?? 'ERROR'} ${err.sqlMessage ?? err.message}`);
  for (const line of explainError(err, cfg)) out.info(line);
}

async function main() {
  dotenv.config({ quiet: true });
  const checkOnly = process.argv.includes('--check');

  console.log(checkOnly ? 'Database connection check' : 'Database setup');
  let cfg;
  try {
    cfg = readDbConfig(process.env);
  } catch (err) {
    out.fail(err.message);
    process.exit(1);
  }
  out.info(`host ${cfg.host}:${cfg.port}   user ${cfg.user}   database ${cfg.database}`);

  // 1. Connect to the MySQL server itself.
  let server;
  try {
    server = await connect(cfg, false);
    const [[row]] = await server.query('SELECT VERSION() AS version');
    out.ok(`Connected to ${/mariadb/i.test(row.version) ? '' : 'MySQL '}${row.version}`);
    if (!supportsCheckConstraints(row.version)) {
      out.fail('This server does not enforce CHECK constraints (needs MySQL 8.0.16+ or MariaDB 10.2.1+).');
      process.exit(1);
    }
  } catch (err) {
    fail(err, cfg, 'Connect');
    process.exit(1);
  }

  // 2. Create the database if it is missing (needs the CREATE privilege; otherwise it must already exist).
  if (!checkOnly) {
    try {
      await server.query(
        `CREATE DATABASE IF NOT EXISTS ${mysql.escapeId(cfg.database)} CHARACTER SET utf8mb4`,
      );
      out.ok(`Database "${cfg.database}" is ready`);
    } catch (err) {
      out.info(`Could not create the database (${err.code}); checking whether it already exists...`);
    }
  }
  await server.end();

  // 3. Connect to the database itself.
  let db;
  try {
    db = await connect(cfg, true, true);
    out.ok(`Logged in to database "${cfg.database}"`);
  } catch (err) {
    fail(err, cfg, 'Open database');
    process.exit(1);
  }
  if (checkOnly) {
    const [tables] = await db.query(
      'SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = \'BASE TABLE\'',
      [cfg.database],
    );
    out.ok(`${tables[0].n} table(s) found`);
    await db.end();
    return;
  }

  // 4. Create the tables.
  const sql = await fs.readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  const expected = parseSchema(sql);
  try {
    await db.query(sql);
    out.ok(`schema.sql applied (${expected.tables.length} tables, safe to run again)`);
  } catch (err) {
    fail(err, cfg, 'Apply schema');
    await db.end();
    process.exit(1);
  }

  // 5. Verify what the database really contains.
  let problems = 0;
  const check = (passed, okText, failText) => {
    if (passed) out.ok(okText);
    else { out.fail(failText); problems += 1; }
  };

  const [tableRows] = await db.query(
    "SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'",
    [cfg.database],
  );
  const existing = tableRows.map((r) => r.name);
  const missingTables = expected.tables.filter((t) => !existing.includes(t));
  check(missingTables.length === 0,
    `All ${expected.tables.length} tables exist: ${expected.tables.join(', ')}`,
    `Missing tables: ${missingTables.join(', ')}`);

  const [checkRows] = await db.query(
    "SELECT CONSTRAINT_NAME AS name FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ? AND CONSTRAINT_TYPE = 'CHECK'",
    [cfg.database],
  );
  const missingChecks = expected.checks.filter((c) => !checkRows.some((r) => r.name === c));
  check(missingChecks.length === 0,
    `Check constraints present: ${expected.checks.join(', ')}`,
    `Missing check constraints: ${missingChecks.join(', ')}`);

  const [uniqueRows] = await db.query(
    "SELECT GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS cols FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'visits' AND INDEX_NAME = 'uq_visits_date_queue' GROUP BY INDEX_NAME",
    [cfg.database],
  );
  check(uniqueRows.length === 1 && uniqueRows[0].cols === 'visit_date,queue_number',
    'Queue numbers are unique per day: visits (visit_date, queue_number)',
    'visits is missing the unique key uq_visits_date_queue (visit_date, queue_number)');

  const [[fkRow]] = await db.query(
    'SELECT COUNT(*) AS n FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ?',
    [cfg.database],
  );
  check(fkRow.n === expected.foreignKeys,
    `${fkRow.n} foreign keys in place`,
    `Expected ${expected.foreignKeys} foreign keys, found ${fkRow.n}`);

  const [[patientsCols]] = await db.query(
    "SELECT GROUP_CONCAT(COLUMN_NAME ORDER BY ORDINAL_POSITION) AS cols FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'patients'",
    [cfg.database],
  );
  check(patientsCols.cols?.includes('birth_date') && patientsCols.cols?.includes('age'),
    'patients has both birth_date and age (either one is enough to register)',
    'patients is missing birth_date or age');

  await db.end();

  console.log('');
  if (problems > 0) {
    console.log(`Finished with ${problems} problem(s). Fix them and run npm run db:setup again.`);
    process.exit(1);
  }
  console.log('Database is ready.');
  console.log('Next: set SEED_RECEPTION_PASSWORD and SEED_DOCTOR_PASSWORD in .env (8+ characters), then run: npm run db:seed');
}

// Run only when executed as a script, not when imported by tests.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`Setup stopped: ${err.code ?? 'ERROR'} ${err.message}`);
    process.exit(1);
  });
}
