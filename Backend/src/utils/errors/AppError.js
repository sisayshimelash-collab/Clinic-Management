// An error that is safe to show to the client: it carries an HTTP status and a readable message.
export class AppError extends Error {
  constructor(status, message, errors) {
    super(message);
    this.name = this.constructor.name;
    this.status = status;
    if (errors) this.errors = errors;
  }
}
