const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

function createSessionToken(userId, config) {
  return jwt.sign({ id: userId }, config.jwtSecret, {
    algorithm: 'HS256',
    jwtid: crypto.randomUUID(),
    expiresIn: '12h'
  });
}

function verifySessionToken(token, config) {
  const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  if (!Number.isSafeInteger(payload.id) || payload.id < 1) {
    throw new Error('Invalid session.');
  }
  return payload;
}

function sessionCookieOptions(config) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    path: '/',
    maxAge: 1000 * 60 * 60 * 12
  };
}

function clearSessionCookieOptions(config) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    path: '/'
  };
}

module.exports = {
  createSessionToken,
  verifySessionToken,
  sessionCookieOptions,
  clearSessionCookieOptions
};
