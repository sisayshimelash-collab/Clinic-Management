import { env } from '../utils/env.js';
import { AppError, NotFoundError } from '../utils/errors/index.js';

export function notFound(req, res, next) {
  next(new NotFoundError('Route not found.'));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Invalid JSON.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ success: false, message: 'Request body is too large.' });
  }
  if (err instanceof AppError) {
    const body = { success: false, message: err.message };
    if (err.errors) body.errors = err.errors;
    return res.status(err.status).json(body);
  }

  // Unexpected error. Log the name and message only: never req.body, req.query or headers
  // (they can hold patient data, NFR-08). A stack trace is added only in development.
  if (env.NODE_ENV === 'development') {
    console.error(err.name, err.message, err.stack);
  } else {
    console.error(err.name, err.message);
  }
  return res.status(500).json({ success: false, message: 'Something went wrong.' });
}
