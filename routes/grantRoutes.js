/**
 * routes/grantRoutes.js
 * Grant CRUD routes
 *
 * GET    /api/grants             — List + search + filter (public)
 * GET    /api/grants/meta        — Categories + stats (public)
 * GET    /api/grants/:id         — Single grant (public)
 * POST   /api/grants             — Create grant (admin)
 * PUT    /api/grants/:id         — Update grant (admin)
 * DELETE /api/grants/:id         — Delete grant (admin)
 */

const express = require('express');
const router = express.Router();

const {
  getGrants,
  getGrantById,
  createGrant,
  updateGrant,
  deleteGrant,
  getGrantsMeta,
} = require('../controllers/grantController');

const { protect, authorize } = require('../middleware/auth');
const {
  validateCreateGrant,
  validateUpdateGrant,
  validateGrantQuery,
  validateObjectId,
} = require('../middleware/validate');
const { adminLimiter, searchLimiter } = require('../middleware/rateLimiter');

// ── Public routes ─────────────────────────────────────────────────────────────

// IMPORTANT: /meta must come BEFORE /:id to avoid "meta" being treated as an ObjectId
router.get('/meta', getGrantsMeta);

router.get('/', searchLimiter, validateGrantQuery, getGrants);

router.get('/:id', validateObjectId, getGrantById);

// ── Admin-only routes ─────────────────────────────────────────────────────────
router.post(
  '/',
  adminLimiter,
  protect,
  authorize('admin'),
  validateCreateGrant,
  createGrant
);

router.put(
  '/:id',
  adminLimiter,
  protect,
  authorize('admin'),
  validateObjectId,
  validateUpdateGrant,
  updateGrant
);

router.delete(
  '/:id',
  adminLimiter,
  protect,
  authorize('admin'),
  validateObjectId,
  deleteGrant
);

module.exports = router;
