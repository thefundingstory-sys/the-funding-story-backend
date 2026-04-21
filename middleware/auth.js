/**
 * middleware/auth.js
 * JWT Authentication & Role-Based Authorization middleware
 *
 * Usage:
 *   router.get('/protected', protect, handler)
 *   router.post('/admin-only', protect, authorize('admin'), handler)
 */

const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { sendError } = require('../utils/response');
const logger = require('../utils/logger');

// ── protect ───────────────────────────────────────────────────────────────────
// Verifies JWT from Authorization header. Attaches user to req.user.
const protect = async (req, res, next) => {
  let token;

  // Support both Bearer token (header) and cookie-based auth
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer ')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }
  // Uncomment if you add cookie support:
  // else if (req.cookies?.token) {
  //   token = req.cookies.token;
  // }

  if (!token) {
    return sendError(res, 401, 'Access denied. No token provided.');
  }

  try {
    // Verify the token signature and expiry
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Fetch fresh user data (catches deactivated accounts)
    const user = await User.findById(decoded.id).select('-password');

    if (!user) {
      return sendError(res, 401, 'Token is valid but user no longer exists.');
    }

    if (!user.isActive) {
      return sendError(res, 401, 'Your account has been deactivated.');
    }

    req.user = user;
    next();

  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return sendError(res, 401, 'Your session has expired. Please log in again.');
    }
    if (error.name === 'JsonWebTokenError') {
      return sendError(res, 401, 'Invalid token. Please log in again.');
    }
    logger.error(`Auth middleware error: ${error.message}`);
    return sendError(res, 500, 'Authentication error.');
  }
};

// ── authorize ─────────────────────────────────────────────────────────────────
// Role-based access control. Must be used AFTER protect middleware.
// Example: authorize('admin') or authorize('admin', 'moderator')
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return sendError(res, 401, 'Not authenticated.');
    }

    if (!roles.includes(req.user.role)) {
      return sendError(
        res,
        403,
        `Access denied. Required role(s): ${roles.join(' or ')}. Your role: ${req.user.role}.`
      );
    }

    next();
  };
};

// ── optionalAuth ──────────────────────────────────────────────────────────────
// Attaches user to req if token is present, but doesn't block if missing.
// Useful for public routes that behave differently for authenticated users.
const optionalAuth = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer ')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) return next(); // No token — continue as guest

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(decoded.id).select('-password');
  } catch (_) {
    // Invalid token — just continue as guest (don't block)
    req.user = null;
  }

  next();
};

module.exports = { protect, authorize, optionalAuth };
