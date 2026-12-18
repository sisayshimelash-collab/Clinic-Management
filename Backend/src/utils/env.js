import dotenv from 'dotenv';

dotenv.config({ quiet: true });

const REQUIRED = [
  'PORT',
  'NODE_ENV',
  'CLIENT_ORIGIN',
  'DB_HOST',
  'DB_PORT',
  'DB_USER',
  'DB_PASSWORD',
  'DB_NAME',
  'JWT_SECRET',
  'JWT_EXPIRES_IN',
  'BCRYPT_ROUNDS',
  'APP_TIMEZONE',
];

const NUMBERS = ['PORT', 'DB_PORT', 'BCRYPT_ROUNDS'];

const missing = REQUIRED.filter((name) => !process.env[name]);
if (missing.length > 0) {
  // Print names only, never values.
  console.error(`Missing required environment variable(s): ${missing.join(', ')}`);
  process.exit(1);
}

const values = {};
for (const name of REQUIRED) {
  values[name] = NUMBERS.includes(name) ? Number(process.env[name]) : process.env[name];
}

const invalid = NUMBERS.filter((name) => !Number.isInteger(values[name]) || values[name] < 0);
if (invalid.length > 0) {
  console.error(`Environment variable(s) must be whole numbers: ${invalid.join(', ')}`);
  process.exit(1);
}

// Optional: used only by `npm run db:seed`, so the server starts without them.
const OPTIONAL = ['SEED_RECEPTION_PASSWORD', 'SEED_DOCTOR_PASSWORD'];
for (const name of OPTIONAL) {
  values[name] = process.env[name] || undefined;
}

export const env = Object.freeze(values);
