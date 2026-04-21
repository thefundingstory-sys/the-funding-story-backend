/**
 * config/db.js
 * MongoDB connection manager with retry logic and event listeners
 */

const mongoose = require('mongoose');
const logger = require('../utils/logger');

// Track connection attempts for retry logic
let retryCount = 0;
const MAX_RETRIES = 5;
const RETRY_DELAY_MS = 5000;

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, {
      // These options prevent deprecation warnings
      serverSelectionTimeoutMS: 5000, // Timeout after 5s instead of 30s
      socketTimeoutMS: 45000,         // Close sockets after 45s of inactivity
    });

    retryCount = 0; // Reset on successful connection
    logger.info(`✅ MongoDB Connected: ${conn.connection.host}`);

  } catch (error) {
    retryCount++;
    logger.error(`❌ MongoDB Connection Error (attempt ${retryCount}/${MAX_RETRIES}): ${error.message}`);

    if (retryCount < MAX_RETRIES) {
      logger.info(`🔄 Retrying connection in ${RETRY_DELAY_MS / 1000}s...`);
      setTimeout(connectDB, RETRY_DELAY_MS);
    } else {
      logger.error('💀 Max retries reached. Exiting process.');
      process.exit(1);
    }
  }
};

// ── Mongoose Event Listeners ───────────────────────────────────────────────
mongoose.connection.on('disconnected', () => {
  logger.warn('⚠️  MongoDB disconnected. Attempting reconnect...');
});

mongoose.connection.on('reconnected', () => {
  logger.info('🔄 MongoDB reconnected successfully.');
});

// Graceful shutdown — close connection when process terminates
process.on('SIGINT', async () => {
  await mongoose.connection.close();
  logger.info('🛑 MongoDB connection closed due to app termination.');
  process.exit(0);
});

module.exports = connectDB;
