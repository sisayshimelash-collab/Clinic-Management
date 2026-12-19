import { ForbiddenError } from '../utils/errors/index.js';

// Allows the request only when the signed-in user's role is one of `roles`.
// Always use it after `authenticate`:  router.post('/', authenticate, authorize('doctor'), ...)
export const authorize = (...roles) => (req, res, next) => {
  if (!req.user) {
    // A route was wired without authenticate: a programming error, so it surfaces as a 500.
    throw new Error('authorize() used before authenticate()');
  }
  if (!roles.includes(req.user.role)) throw new ForbiddenError();
  next();
};
