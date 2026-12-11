const crypto = require('node:crypto');
const { OAuth2Client } = require('google-auth-library');
const configDefault = require('../config/env');
const dbDefault = require('../config/database');

const TRANSACTION_TTL_MS = 5 * 60 * 1000;
const GOOGLE_SCOPES = Object.freeze(['openid', 'email', 'profile']);

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function constantTimeEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

class GoogleOAuthService {
  constructor({ db = dbDefault, config = configDefault, client } = {}) {
    this.db = db;
    this.config = config;
    this.client = client || new OAuth2Client({
      clientId: config.googleClientId,
      clientSecret: config.googleClientSecret,
      redirectUri: config.googleCallbackUrl
    });
  }

  isConfigured() {
    return Boolean(this.config.googleAuthConfigured);
  }

  async begin({ purpose, userId = null, sessionToken = null }) {
    if (!this.isConfigured()) {
      const error = new Error('Google sign-in is not configured.');
      error.code = 'not_configured';
      throw error;
    }
    if (!['login', 'link'].includes(purpose)) throw new Error('Invalid OAuth purpose.');
    if (purpose === 'link' && (!Number.isSafeInteger(userId) || !sessionToken)) {
      throw new Error('An authenticated session is required to link Google.');
    }

    const { codeVerifier, codeChallenge } = await this.client.generateCodeVerifierAsync();
    const state = crypto.randomBytes(32).toString('base64url');
    const nonce = crypto.randomBytes(32).toString('base64url');
    const browserBinding = crypto.randomBytes(32).toString('base64url');
    const now = Date.now();
    this.db.prepare('DELETE FROM oauth_transactions WHERE expires_at <= ?').run(now);

    this.db.prepare(`
      INSERT INTO oauth_transactions (
        state_hash, browser_hash, nonce, code_verifier, purpose,
        user_id, session_hash, created_at, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      sha256(state),
      sha256(browserBinding),
      nonce,
      codeVerifier,
      purpose,
      purpose === 'link' ? userId : null,
      purpose === 'link' ? sha256(sessionToken) : null,
      now,
      now + TRANSACTION_TTL_MS
    );

    const authorizationUrl = this.client.generateAuthUrl({
      response_type: 'code',
      scope: [...GOOGLE_SCOPES],
      state,
      nonce,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      prompt: 'select_account'
    });

    return {
      state,
      browserBinding,
      expiresAt: now + TRANSACTION_TTL_MS,
      authorizationUrl
    };
  }

  consume(state, browserBinding) {
    if (typeof state !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(state)
      || typeof browserBinding !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(browserBinding)) {
      return { transaction: null, error: 'invalid_transaction' };
    }

    const consumeTransaction = this.db.transaction(() => {
      const row = this.db.prepare(
        'SELECT * FROM oauth_transactions WHERE state_hash = ?'
      ).get(sha256(state));
      if (!row || !constantTimeEqual(row.browser_hash, sha256(browserBinding))) return null;
      this.db.prepare('DELETE FROM oauth_transactions WHERE state_hash = ?').run(row.state_hash);
      return row;
    });

    const transaction = consumeTransaction();
    if (!transaction) return { transaction: null, error: 'invalid_transaction' };
    if (transaction.expires_at <= Date.now()) {
      return { transaction, error: 'expired_transaction' };
    }
    return { transaction, error: null };
  }

  async complete({ state, browserBinding, code, providerError }) {
    const result = this.consume(state, browserBinding);
    if (result.error) return result;

    if (providerError) {
      return {
        transaction: result.transaction,
        error: providerError === 'access_denied' ? 'cancelled' : 'provider_error'
      };
    }
    if (typeof code !== 'string' || !code || code.length > 4096) {
      return { transaction: result.transaction, error: 'invalid_transaction' };
    }

    try {
      const { tokens } = await this.client.getToken({
        code,
        codeVerifier: result.transaction.code_verifier,
        redirect_uri: this.config.googleCallbackUrl
      });
      if (!tokens?.id_token) {
        return { transaction: result.transaction, error: 'invalid_id_token' };
      }

      const ticket = await this.client.verifyIdToken({
        idToken: tokens.id_token,
        audience: this.config.googleClientId
      });
      const payload = ticket?.getPayload?.();
      const issuerIsValid = payload?.iss === 'https://accounts.google.com'
        || payload?.iss === 'accounts.google.com';
      const audiences = Array.isArray(payload?.aud) ? payload.aud : [payload?.aud];
      const audienceIsValid = audiences.includes(this.config.googleClientId)
        && (audiences.length === 1 || payload?.azp === this.config.googleClientId)
        && (!payload?.azp || payload.azp === this.config.googleClientId);
      const expiresAt = Number(payload?.exp) * 1000;

      if (!payload || !issuerIsValid || !audienceIsValid
        || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
        return { transaction: result.transaction, error: 'invalid_id_token' };
      }
      if (!constantTimeEqual(payload.nonce, result.transaction.nonce)) {
        return { transaction: result.transaction, error: 'invalid_nonce' };
      }
      if (payload.email_verified !== true && payload.email_verified !== 'true') {
        return { transaction: result.transaction, error: 'unverified_email' };
      }

      const subject = typeof payload.sub === 'string' ? payload.sub.trim() : '';
      const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
      if (!subject || subject.length > 255 || !email || email.length > 320 || !email.includes('@')) {
        return { transaction: result.transaction, error: 'invalid_id_token' };
      }

      return {
        transaction: result.transaction,
        identity: { subject, email },
        error: null
      };
    } catch {
      // Do not log provider responses, authorization codes, or token material.
      return { transaction: result.transaction, error: 'provider_error' };
    }
  }
}

function createGoogleOAuthService(options) {
  return new GoogleOAuthService(options);
}

const service = createGoogleOAuthService();
service.createGoogleOAuthService = createGoogleOAuthService;
service.constants = Object.freeze({ TRANSACTION_TTL_MS, GOOGLE_SCOPES });

module.exports = service;
