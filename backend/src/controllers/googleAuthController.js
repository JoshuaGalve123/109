const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const dbDefault = require('../config/database');
const configDefault = require('../config/env');
const googleOAuthDefault = require('../services/googleOAuthService');
const {
  createSessionToken,
  sessionCookieOptions,
  verifySessionToken
} = require('../services/sessionService');

const OAUTH_COOKIE_PREFIX = 'laundry_oauth_';
const OAUTH_COOKIE_PATH = '/api/auth/google/callback';

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function constantTimeEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function createGoogleAuthController({
  db = dbDefault,
  config = configDefault,
  googleOAuth = googleOAuthDefault
} = {}) {
  function redirectLocation(purpose, result) {
    const page = purpose === 'link' ? '/settings' : '/login';
    const url = new URL(page, config.frontendOrigin);
    if (result) url.searchParams.set('google', result);
    return url.toString();
  }

  function redirectResult(res, purpose, result) {
    return res.redirect(303, redirectLocation(purpose, result));
  }

  function oauthCookieOptions(configuredMaxAge) {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.cookieSecure,
      path: OAUTH_COOKIE_PATH,
      maxAge: configuredMaxAge
    };
  }

  function setOAuthCookie(res, transaction) {
    const name = OAUTH_COOKIE_PREFIX + transaction.state;
    const maxAge = Math.max(0, transaction.expiresAt - Date.now());
    res.cookie(name, transaction.browserBinding, oauthCookieOptions(maxAge));
  }

  function clearOAuthCookie(res, state) {
    if (typeof state !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(state)) return;
    res.clearCookie(OAUTH_COOKIE_PREFIX + state, oauthCookieOptions(undefined));
  }

  function status(_req, res) {
    res.set('Cache-Control', 'no-store');
    res.json({ enabled: googleOAuth.isConfigured() });
  }

  async function startLogin(_req, res) {
    if (!googleOAuth.isConfigured()) {
      return redirectResult(res, 'login', 'not_configured');
    }
    try {
      const transaction = await googleOAuth.begin({ purpose: 'login' });
      setOAuthCookie(res, transaction);
      return res.redirect(302, transaction.authorizationUrl);
    } catch {
      return redirectResult(res, 'login', 'failed');
    }
  }

  async function startLink(req, res) {
    if (!googleOAuth.isConfigured()) {
      return res.status(503).json({ error: 'Google account linking is not configured.' });
    }
    const password = String(req.body?.current_password || '');
    const localUser = db.prepare('SELECT password_hash FROM users WHERE id = ? AND active = 1')
      .get(req.user.id);
    if (!localUser || !localUser.password_hash || !bcrypt.compareSync(password, localUser.password_hash)) {
      return res.status(401).json({ error: 'Your current password is incorrect.' });
    }

    try {
      const transaction = await googleOAuth.begin({
        purpose: 'link',
        userId: req.user.id,
        sessionToken: req.authSessionToken
      });
      setOAuthCookie(res, transaction);
      return res.json({ authorizationUrl: transaction.authorizationUrl });
    } catch {
      return res.status(503).json({ error: 'Could not start Google account linking. Try again.' });
    }
  }

  function callbackError(error) {
    const publicErrors = new Set([
      'cancelled',
      'expired_transaction',
      'invalid_transaction',
      'not_linked',
      'account_unavailable',
      'already_linked',
      'already_connected',
      'session_changed',
      'unverified_email',
      'not_configured'
    ]);
    if (error === 'invalid_nonce' || error === 'invalid_id_token') return 'invalid_transaction';
    if (error === 'provider_error') return 'failed';
    return publicErrors.has(error) ? error : 'failed';
  }

  async function callback(req, res) {
    res.set('Cache-Control', 'no-store');
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    let purpose = 'login';
    const cookieName = /^[A-Za-z0-9_-]{43}$/.test(state)
      ? OAUTH_COOKIE_PREFIX + state
      : null;
    const browserBinding = cookieName ? req.cookies?.[cookieName] : undefined;
    clearOAuthCookie(res, state);

    try {
      const result = await googleOAuth.complete({
        state,
        browserBinding,
        code: typeof req.query.code === 'string' ? req.query.code : '',
        providerError: typeof req.query.error === 'string' ? req.query.error : ''
      });
      purpose = result.transaction?.purpose || 'login';
      if (result.error) return redirectResult(res, purpose, callbackError(result.error));

      if (purpose === 'link') {
        const token = req.cookies?.laundry_token;
        let payload;
        try {
          payload = verifySessionToken(token, config);
        } catch {
          return redirectResult(res, 'link', 'session_changed');
        }
        const currentUser = db.prepare(`
          SELECT id, active FROM users WHERE id = ?
        `).get(payload.id);
        if (!currentUser || !currentUser.active
          || currentUser.id !== result.transaction.user_id
          || !constantTimeEqual(sha256(token), result.transaction.session_hash)) {
          return redirectResult(res, 'link', 'session_changed');
        }

        const currentConnection = db.prepare(`
          SELECT provider_subject FROM user_auth_providers
          WHERE user_id = ? AND provider = 'google'
        `).get(currentUser.id);
        if (currentConnection) {
          return redirectResult(res, 'link', currentConnection.provider_subject === result.identity.subject
            ? 'already_connected'
            : 'different_google_connected');
        }

        const linkedIdentity = db.prepare(`
          SELECT user_id FROM user_auth_providers
          WHERE provider = 'google' AND provider_subject = ?
        `).get(result.identity.subject);
        if (linkedIdentity) {
          return redirectResult(res, 'link', linkedIdentity.user_id === currentUser.id
            ? 'already_connected'
            : 'already_linked');
        }

        try {
          db.prepare(`
            INSERT INTO user_auth_providers (user_id, provider, provider_subject, provider_email)
            VALUES (?, 'google', ?, ?)
          `).run(currentUser.id, result.identity.subject, result.identity.email);
        } catch (error) {
          if (String(error?.code || '').includes('CONSTRAINT')) {
            const linkedBySubject = db.prepare(`
              SELECT user_id FROM user_auth_providers
              WHERE provider = 'google' AND provider_subject = ?
            `).get(result.identity.subject);
            if (linkedBySubject && linkedBySubject.user_id !== currentUser.id) {
              return redirectResult(res, 'link', 'already_linked');
            }
            const otherConnection = db.prepare(`
              SELECT id FROM user_auth_providers WHERE user_id = ? AND provider = 'google'
            `).get(currentUser.id);
            if (otherConnection) return redirectResult(res, 'link', 'different_google_connected');
          }
          return redirectResult(res, 'link', 'failed');
        }
        return redirectResult(res, 'link', 'connected');
      }

      const localUser = db.prepare(`
        SELECT u.id, u.name, u.email, u.role, u.active
        FROM user_auth_providers p
        JOIN users u ON u.id = p.user_id
        WHERE p.provider = 'google' AND p.provider_subject = ?
      `).get(result.identity.subject);
      if (!localUser) return redirectResult(res, 'login', 'not_linked');
      if (!localUser.active) return redirectResult(res, 'login', 'account_unavailable');

      const sessionToken = createSessionToken(localUser.id, config);
      res.cookie('laundry_token', sessionToken, sessionCookieOptions(config));
      return res.redirect(303, config.frontendOrigin);
    } catch {
      return redirectResult(res, purpose, 'failed');
    }
  }

  function connections(req, res) {
    res.set('Cache-Control', 'no-store');
    const connection = db.prepare(`
      SELECT provider_email, created_at
      FROM user_auth_providers
      WHERE user_id = ? AND provider = 'google'
    `).get(req.user.id);
    res.json({
      google: {
        enabled: googleOAuth.isConfigured(),
        connected: Boolean(connection),
        email: connection?.provider_email || null,
        createdAt: connection?.created_at || null
      }
    });
  }

  function unlink(req, res) {
    if (req.body?.confirmed !== true) {
      return res.status(400).json({ error: 'Confirm that you want to disconnect Google.' });
    }
    const password = String(req.body?.current_password || '');
    const user = db.prepare('SELECT password_hash FROM users WHERE id = ? AND active = 1')
      .get(req.user.id);
    const otherProvider = db.prepare(`
      SELECT COUNT(*) AS count FROM user_auth_providers
      WHERE user_id = ? AND provider <> 'google'
    `).get(req.user.id);
    if (!user?.password_hash && !otherProvider?.count) {
      return res.status(409).json({ error: 'Connect another sign-in method before disconnecting Google.' });
    }
    if (!user?.password_hash || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: 'Your current password is incorrect.' });
    }

    const result = db.prepare(`
      DELETE FROM user_auth_providers WHERE user_id = ? AND provider = 'google'
    `).run(req.user.id);
    if (!result.changes) return res.status(404).json({ error: 'No Google account is connected.' });

    res.json({ message: 'Google account disconnected.' });
  }

  return { status, startLogin, startLink, callback, connections, unlink };
}

module.exports = createGoogleAuthController;
