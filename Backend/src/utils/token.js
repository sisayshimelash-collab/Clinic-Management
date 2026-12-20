import jwt from 'jsonwebtoken';
import { env } from './env.js';

// The token carries only what the API needs: who (sub), which role, and a display name.
// `sub` is a string because the JWT standard requires it.
export function signToken(user) {
  return jwt.sign(
    { sub: String(user.id), role: user.role, name: user.name },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN, algorithm: 'HS256' },
  );
}

// Returns the token's payload, or throws if the signature, algorithm or expiry is wrong.
export function verifyToken(token) {
  return jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
}

const ROLES = ['reception', 'doctor'];

// Verifies a token and returns { id, role, name, exp } (exp in seconds since 1970).
// Throws unless it is a token this API issued. Used by both the HTTP middleware and the socket handshake.
export function readUserFromToken(token) {
  const payload = verifyToken(token);
  const id = Number(payload.sub);
  if (!Number.isInteger(id) || id < 1 || !ROLES.includes(payload.role)) {
    throw new Error('Not a token this API issues');
  }
  return { id, role: payload.role, name: payload.name, exp: payload.exp };
}
