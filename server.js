require('dotenv').config();
const express    = require('express');
const cors       = require('cors');
const helmet     = require('helmet');
const morgan     = require('morgan');
const mongoSanitize = require('express-mongo-sanitize');

const connectDB          = require('./config/db');
const { errorHandler }   = require('./middleware/errorHandler');
const { apiLimiter }     = require('./middleware/rateLimiter');
const { initCronJobs }   = require('./utils/cronJobs');
const logger             = require('./utils/logger');

const authRoutes  = require('./routes/authRoutes');
const grantRoutes = require('./routes/grantRoutes');

const app = express();

connectDB();

app.use(helmet());

app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: false,
}));

app.use(mongoSanitize());
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

app.use('/api', apiLimiter);

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'OK',
    environment: process.env.NODE_ENV,
    timestamp: new Date().toISOString(),
    uptime: `${Math.floor(process.uptime())}s`,
  });
});

app.use('/api/auth',   authRoutes);
app.use('/api/grants', grantRoutes);

app.get('/api', (req, res) => {
  res.json({
    success: true,
    message: 'Film Grants API — v1.0',
    endpoints: {
      auth: [
        'POST /api/auth/register',
        'POST /api/auth/login',
        'GET  /api/auth/me',
        'PUT  /api/auth/me',
        'PUT  /api/auth/password',
        'GET  /api/auth/users (admin)',
      ],
      grants: [
        'GET    /api/grants',
        'GET    /api/grants/meta',
        'GET    /api/grants/:id',
        'POST   /api/grants (admin)',
        'PUT    /api/grants/:id (admin)',
        'DELETE /api/grants/:id (admin)',
      ],
    },
  });
});

app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

app.use(errorHandler);

const PORT = parseInt(process.env.PORT) || 5000;

const server = app.listen(PORT, () => {
  logger.info(`
  ╔══════════════════════════════════════════════════╗
  ║   🎬 Film Grants API Server Started              ║
  ║   Port:    ${PORT}                                   ║
  ║   Health:  http://localhost:${PORT}/health           ║
  ║   API:     http://localhost:${PORT}/api              ║
  ╚══════════════════════════════════════════════════╝
  `);
  if (process.env.NODE_ENV !== 'test') {
    initCronJobs();
  }
});

const gracefulShutdown = (signal) => {
  logger.info(`${signal} received. Shutting down gracefully...`);
  server.close(() => {
    logger.info('HTTP server closed.');
    process.exit(0);
  });
  setTimeout(() => {
    process.exit(1);
  }, 10000);
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT',  () => gracefulShutdown('SIGINT'));
process.on('unhandledRejection', (reason, promise) => {
  logger.error(`Unhandled Rejection: ${reason}`);
  gracefulShutdown('UNHANDLED_REJECTION');
});

module.exports = app;