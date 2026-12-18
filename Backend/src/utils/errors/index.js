import { AppError } from './AppError.js';

export { AppError };

export class BadRequestError extends AppError {
  constructor(message, errors) {
    super(400, message, errors);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message) {
    super(401, message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to do this.') {
    super(403, message);
  }
}

export class NotFoundError extends AppError {
  constructor(message) {
    super(404, message);
  }
}

export class ConflictError extends AppError {
  constructor(message) {
    super(409, message);
  }
}
