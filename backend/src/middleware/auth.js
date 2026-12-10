
const jwt = require('jsonwebtoken');
const db = require('../db');

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;

  if (secret) return secret;

  if (process.env.NODE_ENV !== 'production') {
    return 'development-only-change-this-secret';
  }

  throw new Error('JWT_SECRET must be configured in production.');
}

function requireAuth(req, res, next) {
  const token = req.cookies?.laundry_token;

  if (!token) {
    return res.status(401).json({
      error: 'Please sign in to continue.'
    });
  }

  try {
    const payload = jwt.verify(token, getJwtSecret());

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
    next();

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
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({
      error: 'Administrator access is required.'
    });
  }

  next();
}

module.exports = {
  requireAuth,
  requireAdmin,
  getJwtSecret
};
