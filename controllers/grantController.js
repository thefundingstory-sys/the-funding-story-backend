/**
 * controllers/grantController.js
 * Complete CRUD for Grants with:
 *  - Full-text search
 *  - Category + deadline + amount filters
 *  - Pagination
 *  - Sorting (latest, deadline, amount)
 *  - View count tracking
 *  - Email notifications on creation
 *
 * Routes:
 *   GET    /api/grants           — Public, with search/filter/paginate
 *   GET    /api/grants/:id       — Public
 *   POST   /api/grants           — Admin only
 *   PUT    /api/grants/:id       — Admin only
 *   DELETE /api/grants/:id       — Admin only
 *   GET    /api/grants/meta      — Categories + stats (public)
 */

const Grant = require('../models/Grant');
const User = require('../models/User');
const { sendSuccess, sendError, sendPaginated, buildPagination } = require('../utils/response');
const { sendNewGrantNotification } = require('../utils/email');
const logger = require('../utils/logger');

// ────────────────────────────────────────────────────────────────────────────────
// @desc    Get all grants — search, filter, paginate, sort
// @route   GET /api/grants
// @access  Public
// ────────────────────────────────────────────────────────────────────────────────
const getGrants = async (req, res, next) => {
  try {
    const {
      keyword,       // Full-text search
      category,      // Exact match
      status,        // active | expired | upcoming
      minAmount,     // Minimum grant amount
      maxAmount,     // Maximum grant amount
      deadlineFrom,  // Deadline range start (YYYY-MM-DD)
      deadlineTo,    // Deadline range end
      featured,      // "true" to show only featured
      sort = 'latest',
      page = 1,
      limit = 12,
    } = req.query;

    // ── Build MongoDB query object ─────────────────────────────────────────
    const query = {};

    // Full-text search (uses the text index on title, description, organization)
    if (keyword && keyword.trim()) {
      query.$text = { $search: keyword.trim() };
    }

    // Category filter
    if (category) {
      query.category = category.toLowerCase();
    }

    // Status filter (defaults to showing active grants if not specified)
    if (status) {
      query.status = status;
    }

    // Amount range filter
    if (minAmount || maxAmount) {
      query.amount = {};
      if (minAmount) query.amount.$gte = parseInt(minAmount);
      if (maxAmount) query.amount.$lte = parseInt(maxAmount);
    }

    // Deadline range filter
    if (deadlineFrom || deadlineTo) {
      query.deadline = {};
      if (deadlineFrom) query.deadline.$gte = new Date(deadlineFrom);
      if (deadlineTo) query.deadline.$lte = new Date(deadlineTo);
    }

    // Featured filter
    if (featured === 'true') {
      query.isFeatured = true;
    }

    // ── Sort options ──────────────────────────────────────────────────────
    let sortQuery = {};
    switch (sort) {
      case 'deadline':
        sortQuery = { deadline: 1 };       // Soonest deadline first
        break;
      case 'amount-asc':
        sortQuery = { amount: 1 };
        break;
      case 'amount-desc':
        sortQuery = { amount: -1 };
        break;
      case 'oldest':
        sortQuery = { createdAt: 1 };
        break;
      case 'latest':
      default:
        // If keyword search, also sort by text score relevance
        sortQuery = keyword
          ? { score: { $meta: 'textScore' }, createdAt: -1 }
          : { isFeatured: -1, createdAt: -1 }; // Featured first, then latest
        break;
    }

    // ── Pagination ────────────────────────────────────────────────────────
    const pageNum = Math.max(1, parseInt(page));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit)));
    const skip = (pageNum - 1) * limitNum;

    // ── Execute query + count in parallel ─────────────────────────────────
    const findQuery = Grant.find(query);

    // Add text score projection for keyword searches
    if (keyword && keyword.trim()) {
      findQuery.select({ score: { $meta: 'textScore' } });
    }

    const [grants, total] = await Promise.all([
      findQuery
        .populate('createdBy', 'name email')
        .sort(sortQuery)
        .skip(skip)
        .limit(limitNum)
        .lean(), // .lean() returns plain JS objects — faster, no Mongoose overhead
      Grant.countDocuments(query),
    ]);

    const pagination = buildPagination(pageNum, limitNum, total);

    return sendPaginated(res, grants, pagination, 'Grants retrieved successfully.');

  } catch (error) {
    next(error);
  }
};

// ────────────────────────────────────────────────────────────────────────────────
// @desc    Get a single grant by ID
// @route   GET /api/grants/:id
// @access  Public
// ────────────────────────────────────────────────────────────────────────────────
const getGrantById = async (req, res, next) => {
  try {
    const grant = await Grant.findById(req.params.id)
      .populate('createdBy', 'name email')
      .populate('updatedBy', 'name email');

    if (!grant) {
      return sendError(res, 404, 'Grant not found.');
    }

    // Increment view count (fire and forget — don't wait)
    Grant.findByIdAndUpdate(req.params.id, { $inc: { viewCount: 1 } }).exec();

    return sendSuccess(res, 200, 'Grant retrieved.', grant);

  } catch (error) {
    next(error);
  }
};

// ────────────────────────────────────────────────────────────────────────────────
// @desc    Create a new grant
// @route   POST /api/grants
// @access  Admin only
// ────────────────────────────────────────────────────────────────────────────────
const createGrant = async (req, res, next) => {
  try {
    // Attach the admin's ID as creator
    req.body.createdBy = req.user._id;

    const grant = await Grant.create(req.body);
    const populated = await grant.populate('createdBy', 'name email');

    logger.info(`📋 Grant created: "${grant.title}" by ${req.user.email}`);

    // Send email notifications to all active users (non-blocking)
    notifyUsersAboutNewGrant(populated).catch((err) =>
      logger.warn(`Grant notification failed: ${err.message}`)
    );

    return sendSuccess(res, 201, 'Grant created successfully.', populated);

  } catch (error) {
    next(error);
  }
};

// ────────────────────────────────────────────────────────────────────────────────
// @desc    Update a grant
// @route   PUT /api/grants/:id
// @access  Admin only
// ────────────────────────────────────────────────────────────────────────────────
const updateGrant = async (req, res, next) => {
  try {
    // Prevent overwriting creator
    delete req.body.createdBy;
    req.body.updatedBy = req.user._id;

    const grant = await Grant.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true, runValidators: true }
    ).populate('createdBy', 'name email').populate('updatedBy', 'name email');

    if (!grant) {
      return sendError(res, 404, 'Grant not found.');
    }

    logger.info(`✏️  Grant updated: "${grant.title}" by ${req.user.email}`);
    return sendSuccess(res, 200, 'Grant updated successfully.', grant);

  } catch (error) {
    next(error);
  }
};

// ────────────────────────────────────────────────────────────────────────────────
// @desc    Delete a grant
// @route   DELETE /api/grants/:id
// @access  Admin only
// ────────────────────────────────────────────────────────────────────────────────
const deleteGrant = async (req, res, next) => {
  try {
    const grant = await Grant.findByIdAndDelete(req.params.id);

    if (!grant) {
      return sendError(res, 404, 'Grant not found.');
    }

    logger.info(`🗑️  Grant deleted: "${grant.title}" by ${req.user.email}`);
    return sendSuccess(res, 200, 'Grant deleted successfully.', null);

  } catch (error) {
    next(error);
  }
};

// ────────────────────────────────────────────────────────────────────────────────
// @desc    Get categories list + aggregate stats
// @route   GET /api/grants/meta
// @access  Public
// ────────────────────────────────────────────────────────────────────────────────
const getGrantsMeta = async (req, res, next) => {
  try {
    const [categoryStats, totals] = await Promise.all([
      // Group by category, get count + avg amount per category
      Grant.aggregate([
        { $match: { status: 'active' } },
        {
          $group: {
            _id: '$category',
            count: { $sum: 1 },
            avgAmount: { $avg: '$amount' },
            maxAmount: { $max: '$amount' },
          },
        },
        { $sort: { count: -1 } },
      ]),

      // Overall totals
      Grant.aggregate([
        {
          $group: {
            _id: null,
            totalGrants: { $sum: 1 },
            activeGrants: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
            totalFundingAvailable: { $sum: '$amount' },
            avgAmount: { $avg: '$amount' },
          },
        },
      ]),
    ]);

    return sendSuccess(res, 200, 'Grant metadata retrieved.', {
      categories: Grant.getCategories(),
      categoryStats,
      totals: totals[0] || {},
    });

  } catch (error) {
    next(error);
  }
};

// ── Internal helper: notify all users about a new grant ──────────────────────
const notifyUsersAboutNewGrant = async (grant) => {
  // Only notify for active grants
  if (grant.status !== 'active') return;

  // Fetch emails of all active users
  const users = await User.find({ isActive: true }).select('email').lean();
  const emails = users.map((u) => u.email);

  if (emails.length > 0) {
    await sendNewGrantNotification(emails, grant);
  }
};

module.exports = {
  getGrants,
  getGrantById,
  createGrant,
  updateGrant,
  deleteGrant,
  getGrantsMeta,
};
