import { UnauthorizedError } from '../utils/errors/index.js';
import { verifyToken } from '../utils/token.js';

const ROLES = ['reception', 'doctor'];

// Reads "Authorization: Bearer <token>", verifies it, and sets req.user from the token's claims.
// Nothing in the request body or query is ever used to decide who the user is or what role they have.
export function authenticate(req, res, next) {
  const match = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '');
  if (!match) throw new UnauthorizedError('Authentication required.');

  let payload;
  try {
    payload = verifyToken(match[1]);
  } catch {
    throw new UnauthorizedError('Invalid or expired token.');
  }

  const id = Number(payload.sub);
  if (!Number.isInteger(id) || id < 1 || !ROLES.includes(payload.role)) {
    // Correctly signed, but not a token this API issues.
    throw new UnauthorizedError('Invalid or expired token.');
  }

  req.user = { id, role: payload.role, name: payload.name };
  next();
}
