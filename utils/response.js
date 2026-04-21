/**
 * utils/response.js
 * Standardized API response helpers
 *
 * All responses share the same envelope structure:
 * {
 *   success: Boolean,
 *   message: String,
 *   data: Object | Array | null,
 *   pagination: Object | null   (for list endpoints)
 * }
 */

// ── Success Response ──────────────────────────────────────────────────────────
const sendSuccess = (res, statusCode = 200, message = 'Success', data = null, extras = {}) => {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
    ...extras,
  });
};

// ── Error Response ────────────────────────────────────────────────────────────
const sendError = (res, statusCode = 500, message = 'Internal Server Error', extras = {}) => {
  return res.status(statusCode).json({
    success: false,
    message,
    ...extras,
  });
};

// ── Paginated Response ────────────────────────────────────────────────────────
const sendPaginated = (res, data, pagination, message = 'Success') => {
  return res.status(200).json({
    success: true,
    message,
    count: data.length,
    pagination,
    data,
  });
};

// ── Build Pagination Object ───────────────────────────────────────────────────
const buildPagination = (page, limit, total) => {
  const totalPages = Math.ceil(total / limit);
  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
    nextPage: page < totalPages ? page + 1 : null,
    prevPage: page > 1 ? page - 1 : null,
  };
};

module.exports = { sendSuccess, sendError, sendPaginated, buildPagination };
