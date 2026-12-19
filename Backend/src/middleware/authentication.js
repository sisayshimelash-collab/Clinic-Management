import { UnauthorizedError } from '../utils/errors/index.js';
import { readUserFromToken } from '../utils/token.js';

// Reads "Authorization: Bearer <token>", verifies it, and sets req.user from the token's claims.
// Nothing in the request body or query is ever used to decide who the user is or what role they have.
export function authenticate(req, res, next) {
  const match = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '');
  if (!match) throw new UnauthorizedError('Authentication required.');

  let user;
  try {
    user = readUserFromToken(match[1]);
  } catch {
    // Bad signature, expired, or correctly signed but not a token this API issues.
    throw new UnauthorizedError('Invalid or expired token.');
  }

  req.user = { id: user.id, role: user.role, name: user.name };
  next();
}
