
const db = require('../config/database');
const config = require('../config/env');
const { verifySessionToken } = require('../services/sessionService');

function requireAuth(req, res, next) {
  const token = req.cookies?.laundry_token;

  if (!token) {
    return res.status(401).json({
      error: 'Please sign in to continue.'
    });
  }

  let payload;
  try {
    payload = verifySessionToken(token, config);
  } catch (error) {
    if (error.message.includes('JWT_SECRET')) {
      console.error(error.message);
      return res.status(500).json({
        error: 'Authentication configuration error.'
      });
    }

    return res.status(401).json({
      error: 'Your session has expired. Please sign in again.'
    });
  }

  const user = db.prepare(`
    SELECT id, name, email, role, active
    FROM users
    WHERE id = ?
  `).get(payload.id);

  if (!user || !user.active) {
    return res.status(401).json({
      error: 'Your account is unavailable.'
    });
  }

  req.user = user;
  Object.defineProperty(req, 'authSessionToken', {
    value: token,
    configurable: true,
    enumerable: false
  });
  next();
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({
      error: 'Administrator access is required.'
    });
  }

  next();
}

module.exports = { requireAuth, requireAdmin };
