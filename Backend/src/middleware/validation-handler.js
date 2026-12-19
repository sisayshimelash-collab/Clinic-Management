import { validationResult } from 'express-validator';
import { BadRequestError } from '../utils/errors/index.js';

// Put last in a validation chain: stops the request with a 400 listing each bad field once.
export function validate(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();

  const seen = new Set();
  const errors = [];
  for (const item of result.array()) {
    const field = item.path ?? item.param;
    if (seen.has(field)) continue;
    seen.add(field);
    errors.push({ field, message: item.msg });
  }
  throw new BadRequestError('Validation failed.', errors);
}
