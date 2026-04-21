/**
 * models/Grant.js
 * Grant Mongoose schema
 * - Full-text search index on title + description + organization
 * - Compound indexes for efficient filtering
 */

const mongoose = require('mongoose');

// ── Enums ────────────────────────────────────────────────────────────────────
const CATEGORIES = [
  'documentary',
  'narrative',
  'short-film',
  'animation',
  'experimental',
  'web-series',
  'feature-film',
  'television',
  'other',
];

const STATUS = ['active', 'expired', 'upcoming'];

const GrantSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Grant title is required'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters'],
      maxlength: [200, 'Title cannot exceed 200 characters'],
    },

    organization: {
      type: String,
      required: [true, 'Organization name is required'],
      trim: true,
      maxlength: [150, 'Organization name cannot exceed 150 characters'],
    },

    amount: {
      // Store as number for sorting/filtering; display formatting on frontend
      type: Number,
      required: [true, 'Grant amount is required'],
      min: [0, 'Amount cannot be negative'],
    },

    // Optional: max amount for range-based grants (e.g. "$5,000–$50,000")
    amountMax: {
      type: Number,
      default: null,
    },

    deadline: {
      type: Date,
      required: [true, 'Application deadline is required'],
    },

    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: {
        values: CATEGORIES,
        message: `Category must be one of: ${CATEGORIES.join(', ')}`,
      },
      lowercase: true,
    },

    link: {
      type: String,
      required: [true, 'Application link is required'],
      match: [/^https?:\/\/.+/, 'Please provide a valid URL (must start with http:// or https://)'],
    },

    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: [20, 'Description must be at least 20 characters'],
      maxlength: [5000, 'Description cannot exceed 5000 characters'],
    },

    // Additional metadata
    eligibility: {
      type: String,
      trim: true,
      maxlength: [1000, 'Eligibility cannot exceed 1000 characters'],
      default: '',
    },

    tags: {
      type: [String],
      default: [],
      validate: {
        validator: (arr) => arr.length <= 10,
        message: 'Cannot have more than 10 tags',
      },
    },

    status: {
      type: String,
      enum: STATUS,
      default: 'active',
    },

    isFeatured: {
      type: Boolean,
      default: false,
    },

    // Track who created/last updated this grant
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    // Analytics: how many times this grant was viewed
    viewCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    // Add virtual fields to JSON output
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// ── Indexes ──────────────────────────────────────────────────────────────────

// Full-text search across title, description, organization
GrantSchema.index(
  { title: 'text', description: 'text', organization: 'text' },
  { weights: { title: 3, organization: 2, description: 1 } } // title matches rank higher
);

// Compound index for common filter combinations
GrantSchema.index({ category: 1, status: 1 });
GrantSchema.index({ deadline: 1, status: 1 });
GrantSchema.index({ amount: 1 });
GrantSchema.index({ isFeatured: -1, createdAt: -1 });
GrantSchema.index({ createdAt: -1 });

// ── Virtual: isExpired ────────────────────────────────────────────────────────
GrantSchema.virtual('isExpired').get(function () {
  return this.deadline < new Date();
});

// ── Virtual: daysUntilDeadline ────────────────────────────────────────────────
GrantSchema.virtual('daysUntilDeadline').get(function () {
  const now = new Date();
  const diff = this.deadline - now;
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
});

// ── Pre-save: Auto-update status based on deadline ───────────────────────────
GrantSchema.pre('save', function (next) {
  const now = new Date();
  if (this.deadline < now && this.status === 'active') {
    this.status = 'expired';
  }
  next();
});

// ── Static: Get valid categories list ────────────────────────────────────────
GrantSchema.statics.getCategories = () => CATEGORIES;

module.exports = mongoose.model('Grant', GrantSchema);
