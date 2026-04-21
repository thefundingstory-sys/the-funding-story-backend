/**
 * middleware/validate.js
 * Input validation rules using express-validator
 *
 * Usage:
 *   router.post('/register', validateRegister, authController.register)
 */

const { body, param, query, validationResult } = require('express-validator');
const { sendError } = require('../utils/response');

// ── Run validation and return errors if any ───────────────────────────────────
const runValidation = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const messages = errors.array().map((e) => e.msg);
    return sendError(res, 400, messages[0], { errors: errors.array() });
  }
  next();
};

// ── Auth Validators ───────────────────────────────────────────────────────────

const validateRegister = [
  body('name')
    .trim()
    .notEmpty().withMessage('Name is required')
    .isLength({ min: 2, max: 50 }).withMessage('Name must be 2–50 characters'),

  body('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Please provide a valid email address')
    .normalizeEmail(),

  body('password')
    .notEmpty().withMessage('Password is required')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Password must contain at least one uppercase letter, one lowercase letter, and one number'),

  runValidation,
];

const validateLogin = [
  body('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Please provide a valid email address')
    .normalizeEmail(),

  body('password')
    .notEmpty().withMessage('Password is required'),

  runValidation,
];

// ── Grant Validators ──────────────────────────────────────────────────────────

const VALID_CATEGORIES = [
  'documentary', 'narrative', 'short-film', 'animation',
  'experimental', 'web-series', 'feature-film', 'television', 'other',
];

const validateCreateGrant = [
  body('title')
    .trim()
    .notEmpty().withMessage('Title is required')
    .isLength({ min: 3, max: 200 }).withMessage('Title must be 3–200 characters'),

  body('organization')
    .trim()
    .notEmpty().withMessage('Organization name is required')
    .isLength({ max: 150 }).withMessage('Organization name cannot exceed 150 characters'),

  body('amount')
    .notEmpty().withMessage('Amount is required')
    .isNumeric().withMessage('Amount must be a number')
    .custom((val) => val >= 0).withMessage('Amount cannot be negative'),

  body('deadline')
    .notEmpty().withMessage('Deadline is required')
    .isISO8601().withMessage('Deadline must be a valid date (YYYY-MM-DD)')
    .custom((val) => new Date(val) > new Date()).withMessage('Deadline must be in the future'),

  body('category')
    .notEmpty().withMessage('Category is required')
    .isIn(VALID_CATEGORIES)
    .withMessage(`Category must be one of: ${VALID_CATEGORIES.join(', ')}`),

  body('link')
    .trim()
    .notEmpty().withMessage('Application link is required')
    .isURL().withMessage('Link must be a valid URL'),

  body('description')
    .trim()
    .notEmpty().withMessage('Description is required')
    .isLength({ min: 20, max: 5000 }).withMessage('Description must be 20–5000 characters'),

  body('eligibility')
    .optional()
    .trim()
    .isLength({ max: 1000 }).withMessage('Eligibility cannot exceed 1000 characters'),

  body('tags')
    .optional()
    .isArray({ max: 10 }).withMessage('Tags must be an array with max 10 items'),

  body('isFeatured')
    .optional()
    .isBoolean().withMessage('isFeatured must be a boolean'),

  runValidation,
];

const validateUpdateGrant = [
  body('title')
    .optional()
    .trim()
    .isLength({ min: 3, max: 200 }).withMessage('Title must be 3–200 characters'),

  body('organization')
    .optional()
    .trim()
    .isLength({ max: 150 }).withMessage('Organization name cannot exceed 150 characters'),

  body('amount')
    .optional()
    .isNumeric().withMessage('Amount must be a number')
    .custom((val) => val >= 0).withMessage('Amount cannot be negative'),

  body('deadline')
    .optional()
    .isISO8601().withMessage('Deadline must be a valid date (YYYY-MM-DD)'),

  body('category')
    .optional()
    .isIn(VALID_CATEGORIES)
    .withMessage(`Category must be one of: ${VALID_CATEGORIES.join(', ')}`),

  body('link')
    .optional()
    .trim()
    .isURL().withMessage('Link must be a valid URL'),

  body('description')
    .optional()
    .trim()
    .isLength({ min: 20, max: 5000 }).withMessage('Description must be 20–5000 characters'),

  runValidation,
];

// ── Query Validators (for GET /grants) ────────────────────────────────────────
const validateGrantQuery = [
  query('page')
    .optional()
    .isInt({ min: 1 }).withMessage('Page must be a positive integer'),

  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),

  query('category')
    .optional()
    .isIn([...VALID_CATEGORIES, ''])
    .withMessage(`Category must be one of: ${VALID_CATEGORIES.join(', ')}`),

  query('sort')
    .optional()
    .isIn(['latest', 'deadline', 'amount-asc', 'amount-desc', 'oldest'])
    .withMessage('Sort must be: latest, deadline, amount-asc, amount-desc, or oldest'),

  runValidation,
];

const validateObjectId = [
  param('id')
    .isMongoId().withMessage('Invalid ID format'),

  runValidation,
];

module.exports = {
  validateRegister,
  validateLogin,
  validateCreateGrant,
  validateUpdateGrant,
  validateGrantQuery,
  validateObjectId,
};
