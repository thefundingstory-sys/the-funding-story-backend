/**
 * middleware/rateLimiter.js
 * Rate limiting using express-rate-limit
 *
 * - General API limiter: 100 req / 15 min per IP
 * - Auth limiter: 10 req / 15 min per IP (brute-force protection)
 * - Admin limiter: 200 req / 15 min per IP (more headroom for admin ops)
 */

const rateLimit = require('express-rate-limit');

// ── Helper to build consistent rate limiter responses ────────────────────────
const buildLimiter = (windowMs, max, message) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,  // Return RateLimit-* headers
    legacyHeaders: false,   // Disable X-RateLimit-* headers
    message: {
      success: false,
      message,
    },
    // Skip rate limiting for internal health checks
    skip: (req) => req.path === '/health',
  });

// ── General API Rate Limiter ──────────────────────────────────────────────────
const apiLimiter = buildLimiter(
  parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 minutes
  parseInt(process.env.RATE_LIMIT_MAX) || 100,
  'Too many requests from this IP. Please try again in 15 minutes.'
);

// ── Auth Rate Limiter (stricter — prevents brute force) ───────────────────────
const authLimiter = buildLimiter(
  15 * 60 * 1000, // 15 minutes
  parseInt(process.env.AUTH_RATE_LIMIT_MAX) || 10,
  'Too many login attempts from this IP. Please try again in 15 minutes.'
);

// ── Admin Rate Limiter (more permissive) ──────────────────────────────────────
const adminLimiter = buildLimiter(
  15 * 60 * 1000,
  200,
  'Too many admin requests from this IP. Please try again in 15 minutes.'
);

// ── Search Rate Limiter ───────────────────────────────────────────────────────
const searchLimiter = buildLimiter(
  60 * 1000, // 1 minute
  30,
  'Too many search requests. Please slow down.'
);

module.exports = { apiLimiter, authLimiter, adminLimiter, searchLimiter };
