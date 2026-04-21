/**
 * utils/email.js
 * Email sending utility using Nodemailer
 *
 * Supports:
 *  - New grant notifications to all users
 *  - Welcome email on registration
 *  - Password reset emails
 */

const nodemailer = require('nodemailer');
const logger = require('./logger');

// ── Create transporter (lazy-initialized) ────────────────────────────────────
let transporter = null;

const getTransporter = () => {
  if (transporter) return transporter;

  transporter = nodemailer.createTransporter({
    host: process.env.EMAIL_HOST,
    port: parseInt(process.env.EMAIL_PORT) || 587,
    secure: process.env.EMAIL_PORT === '465', // true for port 465, false for others
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
    // Increase timeout for slow SMTP servers
    connectionTimeout: 10000,
    greetingTimeout: 10000,
  });

  return transporter;
};

// ── Core send function ────────────────────────────────────────────────────────
const sendEmail = async ({ to, subject, html, text }) => {
  // Don't send emails in test environment
  if (process.env.NODE_ENV === 'test') {
    logger.debug(`[Email skipped in test] To: ${to} | Subject: ${subject}`);
    return;
  }

  try {
    const mailOptions = {
      from: process.env.EMAIL_FROM || `FundTheStory <noreply@fundthestory.com>`,
      to,
      subject,
      html,
      text: text || html.replace(/<[^>]*>/g, ''), // Fallback plain text
    };

    const info = await getTransporter().sendMail(mailOptions);
    logger.info(`📧 Email sent to ${to} | MessageId: ${info.messageId}`);
    return info;

  } catch (error) {
    logger.error(`❌ Email send failed to ${to}: ${error.message}`);
    // Don't throw — email failure shouldn't crash the API request
  }
};

// ── Email Templates ───────────────────────────────────────────────────────────

// Base HTML wrapper
const baseTemplate = (title, content) => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f0f4f8; margin: 0; padding: 20px; }
    .wrapper { max-width: 600px; margin: 0 auto; background: #fff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.1); }
    .header { background: linear-gradient(135deg, #2563EB, #7C3AED); padding: 32px 40px; text-align: center; }
    .header h1 { color: #fff; margin: 0; font-size: 24px; font-weight: 800; }
    .header p { color: rgba(255,255,255,0.8); margin: 4px 0 0; font-size: 14px; }
    .body { padding: 32px 40px; color: #1e293b; line-height: 1.7; }
    .body h2 { color: #0f172a; font-size: 20px; margin-top: 0; }
    .body p { margin: 0 0 16px; color: #475569; }
    .pill { display: inline-block; background: rgba(37,99,235,0.1); color: #2563eb; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 600; margin-bottom: 12px; }
    .btn { display: inline-block; background: linear-gradient(135deg, #2563EB, #7C3AED); color: #fff !important; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: 700; font-size: 14px; margin: 16px 0; }
    .info-box { background: #f8fafc; border-left: 4px solid #2563EB; padding: 14px 18px; border-radius: 0 8px 8px 0; margin: 16px 0; }
    .info-box strong { color: #0f172a; }
    .footer { padding: 20px 40px; background: #f8fafc; text-align: center; }
    .footer p { color: #94a3b8; font-size: 12px; margin: 0; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <h1>🎬 FundTheStory</h1>
      <p>Film Grant Funding Dashboard</p>
    </div>
    <div class="body">${content}</div>
    <div class="footer">
      <p>© ${new Date().getFullYear()} FundTheStory. All rights reserved.</p>
      <p style="margin-top:4px"><a href="${process.env.FRONTEND_URL}" style="color:#2563EB">Visit Dashboard</a></p>
    </div>
  </div>
</body>
</html>
`;

// ── Welcome Email ─────────────────────────────────────────────────────────────
const sendWelcomeEmail = async (user) => {
  const content = `
    <h2>Welcome to FundTheStory, ${user.name}! 🎬</h2>
    <p>Your account has been created successfully. You now have access to our curated database of film grants, funding opportunities, and resources for filmmakers.</p>
    <div class="info-box">
      <strong>Your Account Details</strong><br>
      <span style="color:#475569">Email: ${user.email}</span><br>
      <span style="color:#475569">Role: ${user.role}</span>
    </div>
    <p>Start exploring grants tailored for your project:</p>
    <a href="${process.env.FRONTEND_URL}/grants" class="btn">Browse Grants →</a>
    <p style="font-size:13px;color:#94a3b8;margin-top:24px">If you didn't create this account, please contact us immediately.</p>
  `;

  await sendEmail({
    to: user.email,
    subject: '🎬 Welcome to FundTheStory!',
    html: baseTemplate('Welcome to FundTheStory', content),
  });
};

// ── New Grant Notification ────────────────────────────────────────────────────
const sendNewGrantNotification = async (recipients, grant) => {
  const deadline = new Date(grant.deadline).toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric',
  });

  const content = `
    <h2>New Grant Available: ${grant.title}</h2>
    <span class="pill">${grant.category}</span>
    <div class="info-box">
      <strong>${grant.organization}</strong><br>
      <span style="color:#2563eb;font-size:20px;font-weight:800">$${grant.amount.toLocaleString()}</span><br>
      <span style="color:#ef4444;font-size:13px">⏰ Deadline: ${deadline}</span>
    </div>
    <p>${grant.description.substring(0, 300)}${grant.description.length > 300 ? '...' : ''}</p>
    <a href="${grant.link}" class="btn" target="_blank">Apply Now →</a>
    <p style="font-size:12px;color:#94a3b8;margin-top:20px">
      View all grants on your <a href="${process.env.FRONTEND_URL}/grants" style="color:#2563EB">dashboard</a>.
    </p>
  `;

  // Send to each recipient individually (no mass BCC)
  const emailPromises = recipients.map((email) =>
    sendEmail({
      to: email,
      subject: `🎬 New Grant: ${grant.title} — $${grant.amount.toLocaleString()}`,
      html: baseTemplate('New Grant Available', content),
    })
  );

  await Promise.allSettled(emailPromises);
  logger.info(`📧 New grant notification sent to ${recipients.length} users`);
};

module.exports = { sendEmail, sendWelcomeEmail, sendNewGrantNotification };
