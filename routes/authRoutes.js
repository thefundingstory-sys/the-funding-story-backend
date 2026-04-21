/**
 * routes/authRoutes.js
 * Authentication routes
 *
 * POST   /api/auth/register      — Register new user
 * POST   /api/auth/login         — Login and get JWT
 * GET    /api/auth/me            — Get own profile (auth required)
 * PUT    /api/auth/me            — Update own profile (auth required)
 * PUT    /api/auth/password      — Change password (auth required)
 * GET    /api/auth/users         — List all users (admin only)
 */

const express = require('express');
const router = express.Router();

const {
  register,
  login,
  getMe,
  updateMe,
  changePassword,
  getAllUsers,
} = require('../controllers/authController');

const { protect, authorize } = require('../middleware/auth');
const { validateRegister, validateLogin } = require('../middleware/validate');
const { authLimiter } = require('../middleware/rateLimiter');

// ── Public routes (rate-limited) ──────────────────────────────────────────────
router.post('/register', authLimiter, validateRegister, register);
router.post('/login',    authLimiter, validateLogin,    login);

// ── Authenticated user routes ─────────────────────────────────────────────────
router.get('/me',       protect, getMe);
router.put('/me',       protect, updateMe);
router.put('/password', protect, changePassword);

// ── Admin-only routes ─────────────────────────────────────────────────────────
router.get('/users', protect, authorize('admin'), getAllUsers);

module.exports = router;
