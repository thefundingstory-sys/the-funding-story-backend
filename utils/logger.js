/**
 * utils/logger.js
 * Structured logger using Winston
 * - Logs to console in dev, to files in production
 */

const { createLogger, format, transports } = require('winston');
const path = require('path');

const { combine, timestamp, printf, colorize, errors, json } = format;

// ── Custom Console Format ────────────────────────────────────────────────────
const consoleFormat = printf(({ level, message, timestamp, stack }) => {
  return `${timestamp} [${level}]: ${stack || message}`;
});

// ── Logger Instance ─────────────────────────────────────────────────────────
const logger = createLogger({
  level: process.env.NODE_ENV === 'production' ? 'warn' : 'debug',
  format: combine(
    timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    errors({ stack: true })  // Log full stack traces for errors
  ),
  transports: [
    // Console output (dev only — pretty + colorized)
    new transports.Console({
      format: combine(colorize(), timestamp({ format: 'HH:mm:ss' }), consoleFormat),
      silent: process.env.NODE_ENV === 'test',
    }),

    // File: all logs (production)
    new transports.File({
      filename: path.join(__dirname, '../logs/combined.log'),
      format: combine(json()),
      maxsize: 5 * 1024 * 1024, // 5MB per file
      maxFiles: 5,              // Keep last 5 files
    }),

    // File: error logs only
    new transports.File({
      filename: path.join(__dirname, '../logs/error.log'),
      level: 'error',
      format: combine(json()),
      maxsize: 5 * 1024 * 1024,
      maxFiles: 5,
    }),
  ],
});

module.exports = logger;
