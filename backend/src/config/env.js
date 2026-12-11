const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const backendRoot = path.resolve(__dirname, '../..');
const configuredDatabasePath = process.env.DATABASE_PATH || 'data/laundry.sqlite';
const port = Number(process.env.PORT || 4000);
const jwtSecret = String(process.env.JWT_SECRET || '').trim();
const nodeEnv = process.env.NODE_ENV || 'development';
const googleClientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
const googleClientSecret = String(process.env.GOOGLE_CLIENT_SECRET || '').trim();
const googleCallbackUrl = String(
  process.env.GOOGLE_CALLBACK_URL || 'http://localhost:4000/api/auth/google/callback'
).trim();

function isValidGoogleCallback(value) {
  try {
    const url = new URL(value);
    const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
    const localHttp = nodeEnv !== 'production'
      && url.protocol === 'http:'
      && localHosts.has(url.hostname);
    const secureHttps = url.protocol === 'https:';
    return (localHttp || secureHttps)
      && url.pathname === '/api/auth/google/callback'
      && !url.search
      && !url.hash
      && !url.username
      && !url.password;
  } catch {
    return false;
  }
}

function frontendUsesHttps(value) {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

const frontendOrigin = process.env.FRONTEND_ORIGIN || 'http://localhost:3000';

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.');
}

if (jwtSecret.length < 32 || /^(replace|change|example)[-_]/i.test(jwtSecret)) {
  throw new Error('Set JWT_SECRET in backend/.env to a random value at least 32 characters long.');
}

module.exports = Object.freeze({
  nodeEnv,
  port,
  frontendOrigin,
  cookieSecure: nodeEnv === 'production' || process.env.COOKIE_SECURE === 'true',
  jwtSecret,
  databasePath: path.isAbsolute(configuredDatabasePath)
    ? configuredDatabasePath
    : path.resolve(backendRoot, configuredDatabasePath),
  adminName: String(process.env.ADMIN_NAME || '').trim(),
  adminEmail: String(process.env.ADMIN_EMAIL || '').trim().toLowerCase(),
  adminPassword: String(process.env.ADMIN_PASSWORD || ''),
  businessName: String(process.env.BUSINESS_NAME || 'My Laundry Shop').trim(),
  resendApiKey: String(process.env.RESEND_API_KEY || ''),
  emailFrom: String(process.env.EMAIL_FROM || ''),
  googleClientId,
  googleClientSecret,
  googleCallbackUrl,
  googleAuthConfigured: Boolean(
    googleClientId
      && googleClientSecret
      && isValidGoogleCallback(googleCallbackUrl)
      && (nodeEnv !== 'production' || frontendUsesHttps(frontendOrigin))
  )
});
