/**
 * controllers/authController.js
 * Handles user registration, login, and profile
 *
 * Routes:
 *   POST /api/auth/register
 *   POST /api/auth/login
 *   GET  /api/auth/me
 *   PUT  /api/auth/me        (update profile)
 *   PUT  /api/auth/password  (change password)
 */

const User = require('../models/User');
const { sendSuccess, sendError } = require('../utils/response');
const { sendWelcomeEmail } = require('../utils/email');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

// ── Helper: Send token response ───────────────────────────────────────────────
const sendTokenResponse = (user, statusCode, res, message) => {
  const token = user.generateJWT();

  return sendSuccess(res, statusCode, message, {
    token,
    user: user.toPublicJSON(),
  });
};

// ────────────────────────────────────────────────────────────────────────────────
// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public
// ────────────────────────────────────────────────────────────────────────────────
const register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    // Check if email already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return sendError(res, 400, 'An account with this email already exists.');
    }

    // Create user (password is hashed by pre-save hook in model)
    const user = await User.create({ name, email, password });

    // Send welcome email (non-blocking — don't fail registration if email fails)
    sendWelcomeEmail(user).catch((err) =>
      logger.warn(`Welcome email failed for ${email}: ${err.message}`)
    );

    logger.info(`✅ New user registered: ${email} (ID: ${user._id})`);

    sendTokenResponse(user, 201, res, 'Account created successfully. Welcome!');

  } catch (error) {
    next(error);
  }
};

// ────────────────────────────────────────────────────────────────────────────────
// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
// ────────────────────────────────────────────────────────────────────────────────
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // Include password field (excluded by default via `select: false` in schema)
    const user = await User.findByEmailWithPassword(email);

    // IMPORTANT: Use generic message to prevent user enumeration attacks
    if (!user) {
      return sendError(res, 401, 'Invalid email or password.');
    }

    // Check if account is active
    if (!user.isActive) {
      return sendError(res, 401, 'Your account has been deactivated. Please contact support.');
    }

    // Compare password
    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return sendError(res, 401, 'Invalid email or password.');
    }

    // Update last login timestamp
    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    logger.info(`✅ User logged in: ${email} (ID: ${user._id})`);

    sendTokenResponse(user, 200, res, 'Login successful.');

  } catch (error) {
    next(error);
  }
};

// ────────────────────────────────────────────────────────────────────────────────
// @desc    Get current logged-in user's profile
// @route   GET /api/auth/me
// @access  Private
// ────────────────────────────────────────────────────────────────────────────────
const getMe = async (req, res, next) => {
  try {
    // req.user is set by protect middleware (already fetched, no need for DB call)
    return sendSuccess(res, 200, 'Profile retrieved.', req.user.toPublicJSON());
  } catch (error) {
    next(error);
  }
};

// ────────────────────────────────────────────────────────────────────────────────
// @desc    Update current user's profile (name, email)
// @route   PUT /api/auth/me
// @access  Private
// ────────────────────────────────────────────────────────────────────────────────
const updateMe = async (req, res, next) => {
  try {
    // Only allow specific fields to be updated via this endpoint
    const allowedFields = ['name', 'email'];
    const updates = {};

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    });

    if (Object.keys(updates).length === 0) {
      return sendError(res, 400, 'No valid fields to update. Allowed: name, email.');
    }

    // Check email uniqueness if being changed
    if (updates.email && updates.email !== req.user.email) {
      const emailExists = await User.findOne({ email: updates.email });
      if (emailExists) {
        return sendError(res, 400, 'This email is already in use by another account.');
      }
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { new: true, runValidators: true }
    );

    logger.info(`✏️  User profile updated: ${user.email}`);
    return sendSuccess(res, 200, 'Profile updated successfully.', user.toPublicJSON());

  } catch (error) {
    next(error);
  }
};

// ────────────────────────────────────────────────────────────────────────────────
// @desc    Change password
// @route   PUT /api/auth/password
// @access  Private
// ────────────────────────────────────────────────────────────────────────────────
const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return sendError(res, 400, 'Both currentPassword and newPassword are required.');
    }

    if (newPassword.length < 8) {
      return sendError(res, 400, 'New password must be at least 8 characters.');
    }

    // Fetch user with password (normally excluded)
    const user = await User.findById(req.user._id).select('+password');

    const isMatch = await user.matchPassword(currentPassword);
    if (!isMatch) {
      return sendError(res, 401, 'Current password is incorrect.');
    }

    if (currentPassword === newPassword) {
      return sendError(res, 400, 'New password cannot be the same as current password.');
    }

    user.password = newPassword; // Will be hashed by pre-save hook
    await user.save();

    logger.info(`🔐 Password changed for user: ${user.email}`);

    // Issue a new token since password changed
    sendTokenResponse(user, 200, res, 'Password changed successfully.');

  } catch (error) {
    next(error);
  }
};

// ────────────────────────────────────────────────────────────────────────────────
// @desc    Get all users (admin only)
// @route   GET /api/auth/users
// @access  Admin
// ────────────────────────────────────────────────────────────────────────────────
const getAllUsers = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    const [users, total] = await Promise.all([
      User.find().sort({ createdAt: -1 }).skip(skip).limit(limit),
      User.countDocuments(),
    ]);

    return sendSuccess(res, 200, 'Users retrieved.', users.map((u) => u.toPublicJSON()), {
      pagination: {
        page, limit, total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { register, login, getMe, updateMe, changePassword, getAllUsers };
