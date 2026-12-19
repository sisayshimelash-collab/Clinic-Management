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
