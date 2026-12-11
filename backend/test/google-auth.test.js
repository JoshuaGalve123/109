const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');

const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'laundry-google-auth-'));
process.env.NODE_ENV = 'test';
process.env.PORT = '4000';
process.env.FRONTEND_ORIGIN = 'http://localhost:3000';
process.env.COOKIE_SECURE = 'false';
process.env.JWT_SECRET = 'isolated-test-secret-do-not-use-outside-tests-123456789';
process.env.DATABASE_PATH = path.join(temporaryDirectory, 'test.sqlite');
process.env.ADMIN_NAME = 'Test Administrator';
process.env.ADMIN_EMAIL = 'admin@laundry.test';
process.env.ADMIN_PASSWORD = 'Admin-test-password-789!';
process.env.GOOGLE_CLIENT_ID = 'test-google-client.apps.googleusercontent.com';
process.env.GOOGLE_CLIENT_SECRET = 'test-only-google-client-secret';
process.env.GOOGLE_CALLBACK_URL = 'http://localhost:4000/api/auth/google/callback';

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const appModule = require('../src/app');
const config = require('../src/config/env');
const db = require('../src/config/database');
const createGoogleAuthController = require('../src/controllers/googleAuthController');
const googleOAuthModule = require('../src/services/googleOAuthService');
const migrateGoogleAuth = require('../src/models/migrations/001_google_auth');

const FRONTEND_ORIGIN = 'http://localhost:3000';
const ADMIN_PASSWORD = 'Admin-test-password-789!';
const STAFF_PASSWORD = 'Staff-test-password-789!';

class MockGoogleOAuthClient {
  constructor() {
    this.sequence = 0;
    this.currentVerifier = '';
    this.verifiersByState = new Map();
    this.authorizationOptions = new Map();
    this.codes = new Map();
    this.failNextTokenExchange = false;
  }

  async generateCodeVerifierAsync() {
    this.sequence += 1;
    this.currentVerifier = `test-code-verifier-${this.sequence}`;
    const codeChallenge = crypto.createHash('sha256')
      .update(this.currentVerifier)
      .digest('base64url');
    return { codeVerifier: this.currentVerifier, codeChallenge };
  }

  generateAuthUrl(options) {
    this.authorizationOptions.set(options.state, { ...options });
    this.verifiersByState.set(options.state, this.currentVerifier);
    const parameters = new URLSearchParams();
    for (const [key, value] of Object.entries(options)) {
      parameters.set(key, Array.isArray(value) ? value.join(' ') : String(value));
    }
    parameters.set('client_id', config.googleClientId);
    parameters.set('redirect_uri', config.googleCallbackUrl);
    return `https://accounts.google.com/o/oauth2/v2/auth?${parameters.toString()}`;
  }

  registerIdentity(state, overrides = {}) {
    const options = this.authorizationOptions.get(state);
    assert.ok(options, 'OAuth state must have an authorization request');
    const code = `mock-code-${this.sequence}-${crypto.randomBytes(4).toString('hex')}`;
    this.codes.set(code, {
      state,
      verifier: this.verifiersByState.get(state),
      payload: {
        iss: 'https://accounts.google.com',
        aud: config.googleClientId,
        exp: Math.floor(Date.now() / 1000) + 300,
        sub: 'google-subject-admin',
        email: 'linked-account@gmail.test',
        email_verified: true,
        nonce: options.nonce,
        ...overrides
      }
    });
    return code;
  }

  async getToken({ code, codeVerifier }) {
    if (this.failNextTokenExchange) {
      this.failNextTokenExchange = false;
      throw new Error('Mock provider network failure');
    }
    const identity = this.codes.get(code);
    assert.ok(identity, 'Only a registered mock authorization code may be exchanged');
    assert.equal(codeVerifier, identity.verifier, 'PKCE verifier must match the initiating transaction');
    return {
      tokens: {
        id_token: `mock-id-token:${code}`,
        access_token: 'mock-access-token-must-not-be-stored',
        refresh_token: 'mock-refresh-token-must-not-be-stored'
      }
    };
  }

  async verifyIdToken({ idToken, audience }) {
    assert.equal(audience, config.googleClientId);
    const code = idToken.replace('mock-id-token:', '');
    const identity = this.codes.get(code);
    assert.ok(identity, 'ID token must belong to the mock exchange');
    if (identity.payload.verificationError) throw new Error('Mock invalid ID token');
    return { getPayload: () => identity.payload };
  }
}

const mockClient = new MockGoogleOAuthClient();
const googleOAuth = googleOAuthModule.createGoogleOAuthService({ db, config, client: mockClient });
const googleAuthController = createGoogleAuthController({ db, config, googleOAuth });
const app = appModule.createApp({ googleAuthController });
const server = app.listen(0, '127.0.0.1');

after(async () => {
  if (server.listening) {
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
  }
  if (db.open) db.close();
  fs.rmSync(temporaryDirectory, { recursive: true, force: true });
});

function cookiePair(response, name) {
  const headers = typeof response.headers.getSetCookie === 'function'
    ? response.headers.getSetCookie()
    : [response.headers.get('set-cookie') || ''];
  const header = headers.find((value) => value.startsWith(`${name}=`));
  assert.ok(header, `Expected ${name} cookie`);
  return header.split(';', 1)[0];
}

function cookieValue(pair) {
  return pair.slice(pair.indexOf('=') + 1);
}

function oauthCookieName(state) {
  return `laundry_oauth_${state}`;
}

async function startLogin() {
  const response = await fetch(`${baseUrl}/api/auth/google`, { redirect: 'manual' });
  assert.equal(response.status, 302);
  const authorizationUrl = new URL(response.headers.get('location'));
  const state = authorizationUrl.searchParams.get('state');
  return {
    response,
    state,
    authorizationUrl,
    oauthCookie: cookiePair(response, oauthCookieName(state))
  };
}

async function login(email, password) {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: FRONTEND_ORIGIN },
    body: JSON.stringify({ email, password })
  });
  return { response, cookie: response.ok ? cookiePair(response, 'laundry_token') : null };
}

async function csrfToken(sessionCookie) {
  const response = await fetch(`${baseUrl}/api/auth/csrf`, {
    headers: { Cookie: sessionCookie }
  });
  assert.equal(response.status, 200);
  return (await response.json()).csrfToken;
}

async function startLink(sessionCookie, password, token) {
  return await fetch(`${baseUrl}/api/auth/google/link`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookie,
      Origin: FRONTEND_ORIGIN,
      'X-CSRF-Token': token
    },
    body: JSON.stringify({ current_password: password })
  });
}

async function finishCallback({ state, oauthCookie, code, providerError, sessionCookie }) {
  const callbackUrl = new URL(`${baseUrl}/api/auth/google/callback`);
  callbackUrl.searchParams.set('state', state);
  if (code) callbackUrl.searchParams.set('code', code);
  if (providerError) callbackUrl.searchParams.set('error', providerError);
  const cookies = [oauthCookie, sessionCookie].filter(Boolean).join('; ');
  return await fetch(callbackUrl, {
    redirect: 'manual',
    headers: cookies ? { Cookie: cookies } : {}
  });
}

function googleResult(response) {
  return new URL(response.headers.get('location')).searchParams.get('google');
}

let baseUrl;
let adminCookie;
let staffCookie;
let adminId;
let staffId;

test('official Google client generates code-flow PKCE parameters without network access', async () => {
  const client = new OAuth2Client({
    clientId: config.googleClientId,
    clientSecret: 'test-only-google-client-secret',
    redirectUri: config.googleCallbackUrl
  });
  const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();
  const state = crypto.randomBytes(32).toString('base64url');
  const nonce = crypto.randomBytes(32).toString('base64url');
  const authorizationUrl = new URL(client.generateAuthUrl({
    response_type: 'code',
    scope: ['openid', 'email', 'profile'],
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    prompt: 'select_account'
  }));

  assert.equal(authorizationUrl.origin, 'https://accounts.google.com');
  assert.equal(authorizationUrl.searchParams.get('client_id'), config.googleClientId);
  assert.equal(authorizationUrl.searchParams.get('redirect_uri'), config.googleCallbackUrl);
  assert.equal(authorizationUrl.searchParams.get('scope'), 'openid email profile');
  assert.equal(authorizationUrl.searchParams.get('state'), state);
  assert.equal(authorizationUrl.searchParams.get('nonce'), nonce);
  assert.equal(authorizationUrl.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(authorizationUrl.searchParams.get('code_challenge'), codeChallenge);
  assert.equal(codeChallenge, crypto.createHash('sha256').update(codeVerifier).digest('base64url'));
  assert.equal(authorizationUrl.searchParams.has('access_type'), false);
  assert.equal(authorizationUrl.searchParams.has('client_secret'), false);
});

test('backend app starts when optional Google credentials are missing', () => {
  const noGoogleDatabase = path.join(temporaryDirectory, 'no-google.sqlite');
  const child = spawnSync(process.execPath, ['-e', `
    const config = require('./src/config/env');
    if (config.googleAuthConfigured) process.exit(10);
    const app = require('./src/app');
    const server = app.listen(0, '127.0.0.1', () => server.close());
  `], {
    cwd: path.join(__dirname, '..'),
    encoding: 'utf8',
    env: {
      ...process.env,
      GOOGLE_CLIENT_ID: '',
      GOOGLE_CLIENT_SECRET: '',
      GOOGLE_CALLBACK_URL: 'http://localhost:4000/api/auth/google/callback',
      DATABASE_PATH: noGoogleDatabase,
      ADMIN_EMAIL: 'no-google@laundry.test',
      ADMIN_PASSWORD: 'No-google-test-password-789!'
    }
  });
  assert.equal(child.status, 0);
  assert.equal(child.error, undefined);
});

test('production OAuth configuration requires HTTPS and production cookies are Secure', () => {
  const backendDirectory = path.join(__dirname, '..');
  const commonEnvironment = {
    ...process.env,
    NODE_ENV: 'production',
    GOOGLE_CLIENT_ID: 'test-google-client.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'test-only-google-client-secret',
    JWT_SECRET: process.env.JWT_SECRET
  };
  const insecure = spawnSync(process.execPath, ['-e', `
    const config = require('./src/config/env');
    if (config.googleAuthConfigured || !config.cookieSecure) process.exit(10);
  `], {
    cwd: backendDirectory,
    encoding: 'utf8',
    env: {
      ...commonEnvironment,
      FRONTEND_ORIGIN: 'http://localhost:3000',
      GOOGLE_CALLBACK_URL: 'http://localhost:4000/api/auth/google/callback'
    }
  });
  assert.equal(insecure.status, 0);

  const secure = spawnSync(process.execPath, ['-e', `
    const config = require('./src/config/env');
    if (!config.googleAuthConfigured || !config.cookieSecure) process.exit(10);
  `], {
    cwd: backendDirectory,
    encoding: 'utf8',
    env: {
      ...commonEnvironment,
      FRONTEND_ORIGIN: 'https://laundry.example.test',
      GOOGLE_CALLBACK_URL: 'https://api.example.test/api/auth/google/callback'
    }
  });
  assert.equal(secure.status, 0);
});

test('Google OAuth, account linking, and existing session flows', async () => {
  if (!server.listening) await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  adminId = db.prepare("SELECT id FROM users WHERE email = 'admin@laundry.test'").get().id;
  staffId = Number(db.prepare(`
    INSERT INTO users (name, email, password_hash, role)
    VALUES (?, ?, ?, 'staff')
  `).run('Test Staff', 'staff@laundry.test', bcrypt.hashSync(STAFF_PASSWORD, 4)).lastInsertRowid);
  const disabledId = Number(db.prepare(`
    INSERT INTO users (name, email, password_hash, role, active)
    VALUES (?, ?, ?, 'staff', 0)
  `).run('Disabled Staff', 'disabled@laundry.test', bcrypt.hashSync('Disabled-test-password', 4)).lastInsertRowid);
  db.prepare(`
    INSERT INTO user_auth_providers (user_id, provider, provider_subject, provider_email)
    VALUES (?, 'google', 'google-subject-disabled', 'disabled@gmail.test')
  `).run(disabledId);

  const originalUser = db.prepare('SELECT id, password_hash, role, active FROM users WHERE id = ?').get(adminId);
  const businessCounts = db.prepare(`
    SELECT 'customers' AS table_name, COUNT(*) AS count FROM customers
    UNION ALL SELECT 'orders', COUNT(*) FROM orders
    UNION ALL SELECT 'payments', COUNT(*) FROM payments
    UNION ALL SELECT 'services', COUNT(*) FROM services
  `).all();
  migrateGoogleAuth(db);
  migrateGoogleAuth(db);
  assert.deepEqual(db.prepare('SELECT id, password_hash, role, active FROM users WHERE id = ?').get(adminId), originalUser);
  assert.deepEqual(db.prepare(`
    SELECT 'customers' AS table_name, COUNT(*) AS count FROM customers
    UNION ALL SELECT 'orders', COUNT(*) FROM orders
    UNION ALL SELECT 'payments', COUNT(*) FROM payments
    UNION ALL SELECT 'services', COUNT(*) FROM services
  `).all(), businessCounts);
  assert.equal(db.pragma('foreign_key_check').length, 0);
  const providerColumns = db.prepare('PRAGMA table_info(user_auth_providers)').all().map((column) => column.name);
  assert.equal(providerColumns.includes('access_token'), false);
  assert.equal(providerColumns.includes('refresh_token'), false);

  const adminLogin = await login('admin@laundry.test', ADMIN_PASSWORD);
  assert.equal(adminLogin.response.status, 200);
  adminCookie = adminLogin.cookie;
  const staffLogin = await login('staff@laundry.test', STAFF_PASSWORD);
  assert.equal(staffLogin.response.status, 200);
  staffCookie = staffLogin.cookie;

  const staffForbidden = await fetch(`${baseUrl}/api/auth/staff`, { headers: { Cookie: staffCookie } });
  assert.equal(staffForbidden.status, 403);
  const adminAllowed = await fetch(`${baseUrl}/api/auth/staff`, { headers: { Cookie: adminCookie } });
  assert.equal(adminAllowed.status, 200);

  const csrf = await csrfToken(adminCookie);
  const noCsrf = await fetch(`${baseUrl}/api/auth/google/link`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie, Origin: FRONTEND_ORIGIN },
    body: JSON.stringify({ current_password: ADMIN_PASSWORD })
  });
  assert.equal(noCsrf.status, 403);
  const wrongOrigin = await fetch(`${baseUrl}/api/auth/google/link`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie, Origin: 'https://attacker.invalid', 'X-CSRF-Token': csrf },
    body: JSON.stringify({ current_password: ADMIN_PASSWORD })
  });
  assert.equal(wrongOrigin.status, 403);
  const badReauth = await startLink(adminCookie, 'incorrect-password', csrf);
  assert.equal(badReauth.status, 401);

  const linkStart = await startLink(adminCookie, ADMIN_PASSWORD, csrf);
  assert.equal(linkStart.status, 200);
  const linkBody = await linkStart.json();
  const linkUrl = new URL(linkBody.authorizationUrl);
  const linkState = linkUrl.searchParams.get('state');
  const linkOAuthCookie = cookiePair(linkStart, oauthCookieName(linkState));
  assert.equal(linkUrl.origin, 'https://accounts.google.com');
  assert.equal(linkUrl.searchParams.get('scope'), 'openid email profile');
  assert.equal(linkUrl.searchParams.get('code_challenge_method'), 'S256');
  assert.ok(linkUrl.searchParams.get('code_challenge'));
  assert.ok(linkUrl.searchParams.get('nonce'));
  assert.ok(linkUrl.searchParams.get('state'));
  assert.equal(linkUrl.searchParams.has('access_type'), false);
  assert.equal(linkUrl.searchParams.has('client_secret'), false);

  const linkedCode = mockClient.registerIdentity(linkState, {
    sub: 'google-subject-admin',
    email: 'a-different-google-email@gmail.test'
  });
  const linkedResponse = await finishCallback({
    state: linkState,
    oauthCookie: linkOAuthCookie,
    code: linkedCode,
    sessionCookie: adminCookie
  });
  assert.equal(linkedResponse.status, 303);
  assert.equal(googleResult(linkedResponse), 'connected');
  const linkedRecord = db.prepare(`
    SELECT user_id, provider, provider_subject, provider_email
    FROM user_auth_providers WHERE provider_subject = 'google-subject-admin'
  `).get();
  assert.deepEqual(linkedRecord, {
    user_id: adminId,
    provider: 'google',
    provider_subject: 'google-subject-admin',
    provider_email: 'a-different-google-email@gmail.test'
  });
  assert.deepEqual(db.prepare('SELECT id, password_hash, role, active FROM users WHERE id = ?').get(adminId), originalUser);
  const replayedLink = await finishCallback({
    state: linkState,
    oauthCookie: linkOAuthCookie,
    code: linkedCode,
    sessionCookie: adminCookie
  });
  assert.equal(googleResult(replayedLink), 'invalid_transaction');

  const connections = await fetch(`${baseUrl}/api/auth/google/connections`, { headers: { Cookie: adminCookie } });
  const connectionStatus = (await connections.json()).google;
  assert.equal(connectionStatus.enabled, true);
  assert.equal(connectionStatus.connected, true);
  assert.equal(connectionStatus.email, 'a-different-google-email@gmail.test');
  assert.equal(typeof connectionStatus.createdAt, 'string');

  const passwordAgain = await login('admin@laundry.test', ADMIN_PASSWORD);
  assert.equal(passwordAgain.response.status, 200);

  const googleLogin = await startLogin();
  const googleLoginCode = mockClient.registerIdentity(googleLogin.state, {
    sub: 'google-subject-admin',
    email: 'a-different-google-email@gmail.test'
  });
  const googleLoginResponse = await finishCallback({
    state: googleLogin.state,
    oauthCookie: googleLogin.oauthCookie,
    code: googleLoginCode
  });
  assert.equal(googleLoginResponse.status, 303);
  assert.equal(googleLoginResponse.headers.get('location'), FRONTEND_ORIGIN);
  const googleSessionCookie = cookiePair(googleLoginResponse, 'laundry_token');
  const currentSession = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: googleSessionCookie } });
  const currentUser = (await currentSession.json()).user;
  assert.equal(currentUser.id, adminId);
  assert.equal(currentUser.role, 'admin');

  const unknownLogin = await startLogin();
  const unknownCode = mockClient.registerIdentity(unknownLogin.state, {
    sub: 'unknown-google-subject',
    email: 'admin@laundry.test'
  });
  const unknownResponse = await finishCallback({
    state: unknownLogin.state,
    oauthCookie: unknownLogin.oauthCookie,
    code: unknownCode
  });
  assert.equal(googleResult(unknownResponse), 'not_linked');
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM user_auth_providers').get().count, 2);

  const disabledLogin = await startLogin();
  const disabledCode = mockClient.registerIdentity(disabledLogin.state, {
    sub: 'google-subject-disabled',
    email: 'disabled@gmail.test'
  });
  const disabledResponse = await finishCallback({
    state: disabledLogin.state,
    oauthCookie: disabledLogin.oauthCookie,
    code: disabledCode
  });
  assert.equal(googleResult(disabledResponse), 'account_unavailable');

  const invalidStateStart = await startLogin();
  const badState = invalidStateStart.state[0] === 'a'
    ? `b${invalidStateStart.state.slice(1)}`
    : `a${invalidStateStart.state.slice(1)}`;
  const invalidStateResponse = await finishCallback({
    state: badState,
    oauthCookie: invalidStateStart.oauthCookie,
    code: 'unused-code'
  });
  assert.equal(googleResult(invalidStateResponse), 'invalid_transaction');
  assert.ok(db.prepare('SELECT 1 FROM oauth_transactions WHERE state_hash = ?')
    .get(crypto.createHash('sha256').update(invalidStateStart.state).digest('hex')));

  const expiredStart = await startLogin();
  db.prepare('UPDATE oauth_transactions SET expires_at = ? WHERE state_hash = ?').run(
    Date.now() - 1,
    crypto.createHash('sha256').update(expiredStart.state).digest('hex')
  );
  const expiredResponse = await finishCallback({
    state: expiredStart.state,
    oauthCookie: expiredStart.oauthCookie,
    code: 'unused-code'
  });
  assert.equal(googleResult(expiredResponse), 'expired_transaction');

  for (const [label, claims] of [
    ['nonce', { nonce: 'wrong-nonce' }],
    ['audience', { aud: 'wrong-client-id' }],
    ['issuer', { iss: 'https://accounts.example.invalid' }],
    ['expiry', { exp: Math.floor(Date.now() / 1000) - 10 }],
    ['email verification', { email_verified: false }],
    ['signature verification', { verificationError: true }]
  ]) {
    const invalidStart = await startLogin();
    const invalidCode = mockClient.registerIdentity(invalidStart.state, claims);
    const invalidResponse = await finishCallback({
      state: invalidStart.state,
      oauthCookie: invalidStart.oauthCookie,
      code: invalidCode
    });
    const expectedResult = label === 'email verification'
      ? 'unverified_email'
      : label === 'signature verification'
        ? 'failed'
        : 'invalid_transaction';
    assert.equal(googleResult(invalidResponse), expectedResult);
  }

  const cancelledStart = await startLogin();
  const cancelled = await finishCallback({
    state: cancelledStart.state,
    oauthCookie: cancelledStart.oauthCookie,
    providerError: 'access_denied'
  });
  assert.equal(googleResult(cancelled), 'cancelled');

  const networkStart = await startLogin();
  mockClient.failNextTokenExchange = true;
  const networkFailure = await finishCallback({
    state: networkStart.state,
    oauthCookie: networkStart.oauthCookie,
    code: 'mock-network-failure'
  });
  assert.equal(googleResult(networkFailure), 'failed');

  const staffCsrf = await csrfToken(staffCookie);
  const duplicateLinkStart = await startLink(staffCookie, STAFF_PASSWORD, staffCsrf);
  assert.equal(duplicateLinkStart.status, 200);
  const duplicateBody = await duplicateLinkStart.json();
  const duplicateUrl = new URL(duplicateBody.authorizationUrl);
  const duplicateState = duplicateUrl.searchParams.get('state');
  const duplicateCookie = cookiePair(duplicateLinkStart, oauthCookieName(duplicateState));
  const duplicateCode = mockClient.registerIdentity(duplicateState, {
    sub: 'google-subject-admin',
    email: 'a-different-google-email@gmail.test'
  });
  const duplicateResponse = await finishCallback({
    state: duplicateState,
    oauthCookie: duplicateCookie,
    code: duplicateCode,
    sessionCookie: staffCookie
  });
  assert.equal(googleResult(duplicateResponse), 'already_linked');
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM user_auth_providers WHERE provider_subject = 'google-subject-admin'").get().count, 1);

  const ownDuplicateStart = await startLink(adminCookie, ADMIN_PASSWORD, csrf);
  const ownDuplicateBody = await ownDuplicateStart.json();
  const ownDuplicateUrl = new URL(ownDuplicateBody.authorizationUrl);
  const ownDuplicateState = ownDuplicateUrl.searchParams.get('state');
  const ownDuplicateCookie = cookiePair(ownDuplicateStart, oauthCookieName(ownDuplicateState));
  const ownDuplicateCode = mockClient.registerIdentity(ownDuplicateState, {
    sub: 'google-subject-admin',
    email: 'a-different-google-email@gmail.test'
  });
  const ownDuplicateResponse = await finishCallback({
    state: ownDuplicateState,
    oauthCookie: ownDuplicateCookie,
    code: ownDuplicateCode,
    sessionCookie: adminCookie
  });
  assert.equal(googleResult(ownDuplicateResponse), 'already_connected');

  const secondIdentityStart = await startLink(adminCookie, ADMIN_PASSWORD, csrf);
  const secondIdentityBody = await secondIdentityStart.json();
  const secondIdentityUrl = new URL(secondIdentityBody.authorizationUrl);
  const secondIdentityState = secondIdentityUrl.searchParams.get('state');
  const secondIdentityCookie = cookiePair(secondIdentityStart, oauthCookieName(secondIdentityState));
  const secondIdentityCode = mockClient.registerIdentity(secondIdentityState, {
    sub: 'different-google-subject',
    email: 'another-google-email@gmail.test'
  });
  const secondIdentityResponse = await finishCallback({
    state: secondIdentityState,
    oauthCookie: secondIdentityCookie,
    code: secondIdentityCode,
    sessionCookie: adminCookie
  });
  assert.equal(googleResult(secondIdentityResponse), 'different_google_connected');

  const sessionMismatchStart = await startLink(adminCookie, ADMIN_PASSWORD, csrf);
  const sessionMismatchBody = await sessionMismatchStart.json();
  const mismatchUrl = new URL(sessionMismatchBody.authorizationUrl);
  const mismatchState = mismatchUrl.searchParams.get('state');
  const mismatchCookie = cookiePair(sessionMismatchStart, oauthCookieName(mismatchState));
  const mismatchCode = mockClient.registerIdentity(mismatchState, { sub: 'google-subject-session-change' });
  const replacementSession = jwt.sign(
    { id: adminId, nonce: 'different-session' },
    config.jwtSecret,
    { algorithm: 'HS256', expiresIn: '12h' }
  );
  const mismatchResponse = await finishCallback({
    state: mismatchState,
    oauthCookie: mismatchCookie,
    code: mismatchCode,
    sessionCookie: `laundry_token=${replacementSession}`
  });
  assert.equal(googleResult(mismatchResponse), 'session_changed');
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM user_auth_providers WHERE provider_subject = 'google-subject-session-change'").get().count, 0);

  const noGoogleConfig = googleOAuthModule.createGoogleOAuthService({
    db,
    config: { ...config, googleAuthConfigured: false },
    client: mockClient
  });
  assert.equal(noGoogleConfig.isConfigured(), false);
  await assert.rejects(() => noGoogleConfig.begin({ purpose: 'login' }), { code: 'not_configured' });

  const unlinkNoConfirmation = await fetch(`${baseUrl}/api/auth/google/unlink`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: adminCookie,
      Origin: FRONTEND_ORIGIN,
      'X-CSRF-Token': csrf
    },
    body: JSON.stringify({ current_password: ADMIN_PASSWORD, confirmed: false })
  });
  assert.equal(unlinkNoConfirmation.status, 400);
  const unlinkBadPassword = await fetch(`${baseUrl}/api/auth/google/unlink`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: adminCookie,
      Origin: FRONTEND_ORIGIN,
      'X-CSRF-Token': csrf
    },
    body: JSON.stringify({ current_password: 'wrong-password', confirmed: true })
  });
  assert.equal(unlinkBadPassword.status, 401);
  const unlinkedResponse = await fetch(`${baseUrl}/api/auth/google/unlink`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: adminCookie,
      Origin: FRONTEND_ORIGIN,
      'X-CSRF-Token': csrf
    },
    body: JSON.stringify({ current_password: ADMIN_PASSWORD, confirmed: true })
  });
  assert.equal(unlinkedResponse.status, 200);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM user_auth_providers WHERE provider_subject = 'google-subject-admin'").get().count, 0);
  assert.equal((await login('admin@laundry.test', ADMIN_PASSWORD)).response.status, 200);

  const logout = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: { Cookie: adminCookie }
  });
  assert.equal(logout.status, 200);
  assert.match(cookiePair(logout, 'laundry_token'), /^laundry_token=$/);
  const afterLogout = await fetch(`${baseUrl}/api/auth/me`);
  assert.equal(afterLogout.status, 401);

  assert.equal(adminId > 0, true);
  assert.equal(staffId > 0, true);
});
