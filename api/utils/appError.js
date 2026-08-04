/**
 * Operational error with an attached HTTP status code. Anything thrown or
 * passed to `next()` as an AppError is treated as a known, client-facing
 * failure by the error handler (as opposed to an unexpected 500).
 */
class AppError extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;
