import bcrypt from 'bcrypt';
import { pool } from '../../../../db/config.js';
import { env } from '../../../utils/env.js';
import { UnauthorizedError } from '../../../utils/errors/index.js';
import { signToken } from '../../../utils/token.js';

// Compared against when the username does not exist, so the response time does not reveal
// whether an account exists.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', env.BCRYPT_ROUNDS);

export async function loginService({ username, password }) {
  const [rows] = await pool.query(
    'SELECT id, name, username, password_hash, role FROM users WHERE username = ?',
    [username],
  );
  const user = rows[0];

  const passwordMatches = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !passwordMatches) {
    // Same message for both causes.
    throw new UnauthorizedError('Wrong username or password.');
  }

  return {
    token: signToken(user),
    user: { id: user.id, name: user.name, username: user.username, role: user.role },
  };
}
