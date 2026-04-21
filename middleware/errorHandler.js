/**
 * middleware/errorHandler.js
 * Centralized Express error handling middleware
 *
 * Handles:
 *  - Mongoose CastError (invalid ObjectId)
 *  - Mongoose ValidationError
 *  - Mongoose duplicate key error (code 11000)
 *  - JWT errors
 *  - Generic server errors
 *
 * Usage: app.use(errorHandler) — must be LAST middleware in Express chain
 */

const logger = require('../utils/logger');

const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;
  error.statusCode = err.statusCode || 500;

  // ── Log the full error for debugging ──────────────────────────────────────
  logger.error(`${req.method} ${req.originalUrl} — ${err.message}`, {
    stack: err.stack,
    body: req.body,
    user: req.user?._id || 'unauthenticated',
  });

  // ── Mongoose: Invalid ObjectId format ────────────────────────────────────
  if (err.name === 'CastError') {
    error.message = `Resource not found with ID: ${err.value}`;
    error.statusCode = 404;
  }

  // ── Mongoose: Validation errors ───────────────────────────────────────────
  if (err.name === 'ValidationError') {
    // Collect all validation messages into a single string
    error.message = Object.values(err.errors)
      .map((e) => e.message)
      .join('. ');
    error.statusCode = 400;
  }

  // ── MongoDB: Duplicate key (e.g., email already exists) ───────────────────
  if (err.code === 11000) {
    const duplicateField = Object.keys(err.keyValue || {}).join(', ');
    error.message = `Duplicate value for: ${duplicateField}. This value is already taken.`;
    error.statusCode = 400;
  }

  // ── JWT Errors ────────────────────────────────────────────────────────────
  if (err.name === 'JsonWebTokenError') {
    error.message = 'Invalid token. Please log in again.';
    error.statusCode = 401;
  }

  if (err.name === 'TokenExpiredError') {
    error.message = 'Token expired. Please log in again.';
    error.statusCode = 401;
  }

  // ── Final response ────────────────────────────────────────────────────────
  res.status(error.statusCode).json({
    success: false,
    message: error.message || 'Internal Server Error',
    // Only expose stack trace in development
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};

// ── Custom Error Class ────────────────────────────────────────────────────────
// Usage: throw new AppError('Not found', 404)
class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true; // Marks as expected/handled error
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = { errorHandler, AppError };
