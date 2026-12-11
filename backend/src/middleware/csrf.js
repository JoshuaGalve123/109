const crypto = require('node:crypto');
const config = require('../config/env');

function tokenForSession(sessionToken, secret = config.jwtSecret) {
  return crypto.createHmac('sha256', secret)
    .update('laundry-desk-csrf-v1\0')
    .update(sessionToken)
    .digest('base64url');
}

function constantTimeEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length
    && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function requireCsrf(req, res, next) {
  const origin = req.get('origin');
  const suppliedToken = req.get('x-csrf-token');
  const expectedToken = req.authSessionToken
    ? tokenForSession(req.authSessionToken)
    : '';

  if (origin !== config.frontendOrigin || !constantTimeEqual(suppliedToken, expectedToken)) {
    return res.status(403).json({ error: 'Your request could not be verified. Refresh the page and try again.' });
  }

  next();
}

module.exports = { requireCsrf, tokenForSession, constantTimeEqual };
