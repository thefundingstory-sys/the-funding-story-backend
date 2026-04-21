/**
 * utils/cronJobs.js
 * Background cron jobs using node-cron
 *
 * Jobs:
 *   1. Auto-expire grants past deadline (runs every hour)
 *   2. Daily digest of new grants (runs at 9 AM every day)
 *   3. Cleanup expired sessions/logs (runs weekly)
 */

const cron = require('node-cron');
const Grant = require('../models/Grant');
const User = require('../models/User');
const { sendEmail } = require('./email');
const logger = require('./logger');

// ── Job 1: Auto-expire grants whose deadline has passed ─────────────────────
const autoExpireGrants = cron.schedule(
  '0 * * * *', // Every hour at :00
  async () => {
    try {
      const result = await Grant.updateMany(
        {
          deadline: { $lt: new Date() },
          status: 'active',
        },
        { $set: { status: 'expired' } }
      );

      if (result.modifiedCount > 0) {
        logger.info(`⏰ Auto-expired ${result.modifiedCount} grant(s).`);
      }
    } catch (error) {
      logger.error(`❌ Auto-expire job failed: ${error.message}`);
    }
  },
  { scheduled: false } // Don't start automatically — started in initCronJobs()
);

// ── Job 2: Daily digest email with upcoming deadlines ────────────────────────
const dailyDigest = cron.schedule(
  '0 9 * * *', // Every day at 9:00 AM
  async () => {
    try {
      logger.info('📬 Running daily grant digest...');

      // Find grants with deadlines in the next 7 days
      const upcoming = await Grant.find({
        status: 'active',
        deadline: {
          $gte: new Date(),
          $lte: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      })
        .sort({ deadline: 1 })
        .limit(5)
        .lean();

      if (upcoming.length === 0) {
        logger.info('📬 No upcoming deadlines for digest.');
        return;
      }

      // Get all active users
      const users = await User.find({ isActive: true }).select('email name').lean();

      if (users.length === 0) return;

      // Build digest HTML
      const grantRows = upcoming
        .map((g) => {
          const deadline = new Date(g.deadline).toLocaleDateString('en-US', {
            month: 'short', day: 'numeric', year: 'numeric',
          });
          const daysLeft = Math.ceil((g.deadline - Date.now()) / (1000 * 60 * 60 * 24));
          return `
            <div style="border:1px solid #e2e8f0;border-radius:8px;padding:14px;margin-bottom:10px;">
              <strong style="color:#0f172a">${g.title}</strong><br>
              <span style="color:#64748b;font-size:13px">${g.organization}</span><br>
              <span style="color:#2563eb;font-weight:700">$${g.amount.toLocaleString()}</span>
              <span style="color:#ef4444;font-size:12px;float:right">⏰ ${daysLeft}d left (${deadline})</span>
            </div>
          `;
        })
        .join('');

      const html = `
        <div style="font-family:sans-serif;max-width:600px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.1)">
          <div style="background:linear-gradient(135deg,#2563EB,#7C3AED);padding:28px;text-align:center">
            <h1 style="color:#fff;margin:0;font-size:22px">🎬 FundTheStory</h1>
            <p style="color:rgba(255,255,255,0.8);margin:4px 0 0;font-size:13px">Daily Grant Digest</p>
          </div>
          <div style="padding:28px">
            <h2 style="color:#0f172a;margin-top:0">Deadlines in the Next 7 Days</h2>
            ${grantRows}
            <div style="text-align:center;margin-top:20px">
              <a href="${process.env.FRONTEND_URL}/grants" style="background:linear-gradient(135deg,#2563EB,#7C3AED);color:#fff;text-decoration:none;padding:12px 28px;border-radius:8px;font-weight:700;display:inline-block">
                View All Grants →
              </a>
            </div>
          </div>
          <div style="padding:16px 28px;background:#f8fafc;text-align:center">
            <p style="color:#94a3b8;font-size:12px;margin:0">© ${new Date().getFullYear()} FundTheStory</p>
          </div>
        </div>
      `;

      // Send to all users (fire and forget)
      const emailPromises = users.map((user) =>
        sendEmail({
          to: user.email,
          subject: `📅 ${upcoming.length} grants closing this week — FundTheStory Digest`,
          html,
        })
      );

      await Promise.allSettled(emailPromises);
      logger.info(`📬 Daily digest sent to ${users.length} users.`);

    } catch (error) {
      logger.error(`❌ Daily digest job failed: ${error.message}`);
    }
  },
  { scheduled: false }
);

// ── Job 3: Weekly cleanup of logs ────────────────────────────────────────────
const weeklyCleanup = cron.schedule(
  '0 2 * * 0', // Every Sunday at 2 AM
  async () => {
    logger.info('🧹 Running weekly cleanup...');
    // Add any cleanup logic here (old logs, expired tokens, etc.)
    // Example: delete expired user sessions, clean up temp data, etc.
  },
  { scheduled: false }
);

// ── Start all jobs ────────────────────────────────────────────────────────────
const initCronJobs = () => {
  autoExpireGrants.start();
  dailyDigest.start();
  weeklyCleanup.start();
  logger.info('⏰ Cron jobs initialized: [autoExpire, dailyDigest, weeklyCleanup]');
};

const stopCronJobs = () => {
  autoExpireGrants.stop();
  dailyDigest.stop();
  weeklyCleanup.stop();
  logger.info('⏰ Cron jobs stopped.');
};

module.exports = { initCronJobs, stopCronJobs };
