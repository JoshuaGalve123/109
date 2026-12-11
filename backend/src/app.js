const config = require('./config/env');
require('./models/database');

const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const { requireAuth } = require('./middleware/auth');
const createAuthRouter = require('./routes/auth').createAuthRouter;
const createGoogleAuthController = require('./controllers/googleAuthController');
const googleOAuth = require('./services/googleOAuthService');

function createApp({ googleAuthController = createGoogleAuthController({ googleOAuth }) } = {}) {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: config.frontendOrigin, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use('/api/auth/login', rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false
  }));
  app.use('/api/auth/google', rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    standardHeaders: 'draft-8',
    legacyHeaders: false
  }));
  app.use('/api/auth/google/link', rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false
  }));
  app.use('/api/auth/google/unlink', rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false
  }));

  app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'laundry-management-api' }));
  app.use('/api/auth', createAuthRouter({ googleController: googleAuthController }));
  app.use('/api', requireAuth);
  app.use('/api/customers', require('./routes/customers'));
  app.use('/api/services', require('./routes/services'));
  app.use('/api/orders', require('./routes/orders'));
  app.use('/api/dashboard', require('./routes/dashboard'));

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  return app;
}

const app = createApp();
app.createApp = createApp;

module.exports = app;
