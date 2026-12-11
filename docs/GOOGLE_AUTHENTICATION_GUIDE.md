# Google Authentication Guide

## Purpose and boundary

Google sign-in is an optional second way to authenticate a person who already has a Laundry Desk account. It is not automatic account registration. The Google identity must be explicitly linked by the signed-in local user. A verified Google email does not, by itself, identify or create a local account.

This implementation uses OAuth 2.0 authorization code flow plus OpenID Connect identity scopes. It requests openid, email, and profile. It does not request offline access, does not store access or refresh tokens, and does not persist Google's ID token.

## Google Cloud setup for local development

The local application configuration is designed around these exact URLs:

| Setting | Value |
| --- | --- |
| Frontend | http://localhost:3000 |
| Backend | http://localhost:4000 |
| Authorized JavaScript origin | http://localhost:3000 |
| Authorized redirect URI | http://localhost:4000/api/auth/google/callback |

Complete the provider-side steps in Google Cloud Console:

1. Create or select a Google Cloud project. Keep track of which project owns the OAuth client.
2. Open Google Auth Platform. The exact navigation label may change, but the app configuration is managed there.
3. Configure application branding: application name, support/contact details, and authorized domain information if applicable.
4. Choose the audience appropriate to the school/shop account policy. For a project used by personal Google accounts, this is normally an external audience; a Workspace-only app may use its organization audience.
5. Add contact information required by Google's consent configuration.
6. If the audience is in Testing mode, add the Google account used for the demonstration as a test user.
7. Create an OAuth client whose application type is Web application.
8. In Authorized JavaScript origins, enter only http://localhost:3000.
9. In Authorized redirect URIs, enter the full callback http://localhost:4000/api/auth/google/callback.
10. Copy the generated client ID and client secret into backend/.env. Keep the secret only on the backend. Do not download a credentials JSON file into the repository.

Branding, audience choice, contact details, test-user status, and the live client cannot be verified from Git files. Treat the list above as the configuration checklist; do not state that a production Google review or consent approval happened unless confirmed in the Google console.

### Origin versus redirect URI

An origin consists of a scheme, host, and optional port. It does not contain a path. The JavaScript origin represents the page where the browser starts the flow. A redirect URI is the full endpoint Google returns to after consent and therefore includes the backend callback path.

The Invalid Origin error occurred when a full callback URL containing a path was entered as a JavaScript origin. Put the frontend origin in Authorized JavaScript origins and put the complete backend callback in Authorized redirect URIs.

### Local environment settings

Set these backend-only values in backend/.env, using the values from your own Google Web client:

~~~dotenv
GOOGLE_CLIENT_ID=your-web-client-id
GOOGLE_CLIENT_SECRET=your-private-web-client-secret
GOOGLE_CALLBACK_URL=http://localhost:4000/api/auth/google/callback
FRONTEND_ORIGIN=http://localhost:3000
~~~

The frontend API base remains the local API URL in frontend/.env. The project reads NUXT_PUBLIC_API_BASE in browser code; never put a client secret, JWT secret, Resend key, or password in a NUXT_PUBLIC variable.

The backend considers Google configured only when both client values are present, the callback URL has the expected callback path and permitted scheme/host, and production frontend/callback configuration uses HTTPS. The Google status endpoint reports a boolean; it does not return the secrets.

## Complete account-linking workflow

1. Sign in with the existing Laundry Desk email and password.
2. Open Settings and locate Connected Accounts.
3. Enter the current local account password. The server verifies the bcrypt hash.
4. The frontend requests a CSRF token and sends it with the link request.
5. The backend creates a link transaction bound to the current local user and session, sets a short-lived callback cookie, and returns Google's authorization URL.
6. The browser opens Google. The user selects the intended account and approves identity scopes.
7. Google redirects to the backend callback with an authorization code and state.
8. The backend validates the transaction and current user session, exchanges the code, verifies the ID token, and checks the Google subject for duplicates.
9. The backend inserts a row in user_auth_providers. The local user row, password hash, role, and ID stay unchanged.
10. The browser returns to Settings with a result message. After signing out, the user can select Sign in with Google and use that linked identity.

A Google email may differ from the local Laundry Desk email. The verified Google subject is the key. This avoids silently merging accounts by an email string.

~~~mermaid
sequenceDiagram
    actor User
    participant UI as Settings page
    participant Browser
    participant API as Express API
    participant DB as SQLite
    participant Google

    User->>UI: Enter current password and select Connect
    UI->>API: GET /api/auth/csrf using local session
    API-->>UI: Session-derived CSRF token
    UI->>API: POST /api/auth/google/link with password, Origin, CSRF
    API->>API: Require session, exact Origin, valid CSRF, bcrypt reauthentication
    API->>DB: Save link transaction for local user and session hash
    API-->>UI: Authorization URL and callback-scoped cookie
    UI->>Browser: Navigate to authorization URL
    Browser->>Google: GET authorization request
    Google-->>User: Select account and consent
    Google-->>Browser: Redirect to callback with code and state
    Browser->>API: GET callback with code, state, and cookie
    API->>DB: Consume one-time transaction
    API->>Google: Exchange code with PKCE verifier
    Google-->>API: ID token
    API->>API: Verify claims and current session binding
    API->>DB: Insert provider subject mapping
    API-->>Browser: Redirect to Settings with connected result
    Browser->>UI: Load Settings page
~~~

## Subsequent Google login

~~~mermaid
sequenceDiagram
    actor User
    participant Login as Nuxt login page
    participant Browser
    participant API as Express API
    participant DB as SQLite
    participant Google

    User->>Login: Select Sign in with Google
    Login->>API: GET /api/auth/google
    API->>DB: Store short-lived login transaction
    API-->>Browser: Set callback cookie and redirect with state, nonce, and PKCE challenge
    Browser->>Google: GET authorization request
    Google-->>User: Select linked Google account
    Google-->>Browser: Redirect to callback with code and state
    Browser->>API: GET callback with code, state, and cookie
    API->>DB: Consume matching transaction and browser binding
    API->>Google: Exchange code and verify ID token
    API->>DB: Find local user by provider subject
    API->>API: Require existing active local user
    API-->>Browser: Set Laundry Desk cookie and redirect to frontend
    Browser->>Login: Load authenticated frontend route
~~~

Unknown Google identities are redirected to login with a not_linked result. The app does not create a user even when the Google email text matches a local email.

## OAuth concepts in this implementation

- OAuth 2.0 authorization code: short-lived code returned by Google to the registered callback. The backend exchanges it for tokens.
- OpenID Connect (OIDC): identity layer on OAuth; the ID token carries signed identity claims for the app to verify.
- ID token: verified by Google Auth Library with the configured client ID as audience. The app checks issuer, audience/authorized party, expiry, nonce, verified email, subject, and email format.
- Access token: provider token returned during exchange; not saved or used as a local session.
- Refresh token: would allow long-lived provider access; the app does not request offline access and has no refresh-token column.
- Scope: requested identity permission. This app asks for openid, email, and profile, not broad Drive/Gmail permissions.
- Subject (sub): stable Google identity key used for linking and future login. Email can change; it is not the mapping key.
- State: random callback correlation value that helps prevent login CSRF. The database stores its SHA-256 hash, and the callback consumes it once.
- PKCE S256: the server generates a random code verifier and sends its SHA-256 challenge. The verifier is required when exchanging the code, limiting the value of a stolen code.
- Nonce: OIDC request value echoed in the ID token, checked to bind the token to this authentication request and help prevent replay.
- Browser binding: a random value is placed in an HTTP-only callback-scoped cookie; only its hash is stored. State alone is not enough to complete the callback.
- OAuth cookie settings: each callback cookie is HTTP-only, SameSite=Lax, limited to /api/auth/google/callback, and Secure in production. Its lifetime matches the five-minute transaction.
- Expiry and single use: transactions expire after five minutes and are deleted when consumed. Expired rows are also pruned.
- Email verification: the token must assert email_verified. This verifies provider email status but still does not create a local user.
- CSRF: link and unlink require the authenticated session, exact configured Origin, and an HMAC-derived X-CSRF-Token. The token is tied to the current session.
- Local session: after verification, the API creates the same Laundry Desk JWT cookie used by password login. Google tokens are not the application session.

## Security flow implementation

The service creates transaction values and stores only hashes for state and browser binding:

~~~js
const { codeVerifier, codeChallenge } =
  await this.client.generateCodeVerifierAsync();
const state = crypto.randomBytes(32).toString('base64url');
const nonce = crypto.randomBytes(32).toString('base64url');
const browserBinding = crypto.randomBytes(32).toString('base64url');
const now = Date.now();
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
~~~

The first four assignments create independent unpredictable values. The insert stores SHA-256 hashes of state and browser binding, the nonce, verifier, purpose, optional link user/session context, and timestamps. The raw state and browser cookie value are not stored in the table. The five-minute expiry is enforced when the row is consumed.

| Code | Meaning |
| --- | --- |
| generateCodeVerifierAsync | Produces the secret verifier and corresponding S256 challenge. |
| randomBytes(32) | Produces unguessable state, nonce, and browser-binding values. |
| sha256(state) and sha256(browserBinding) | Store hashes instead of the raw values. |
| purpose === 'link' ? userId : null | Associates only a link transaction with a local user. |
| sha256(sessionToken) | Binds a link callback to the session that initiated it. |
| now + TRANSACTION_TTL_MS | Expires the transaction after five minutes. |

During completion, Google Auth Library verifies the ID token signature and audience; the service then checks the claims:

~~~js
const ticket = await this.client.verifyIdToken({
  idToken: tokens.id_token,
  audience: this.config.googleClientId
});
const payload = ticket?.getPayload?.();

if (!payload || !issuerIsValid || !audienceIsValid
  || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
  return { transaction, error: 'invalid_id_token' };
}
if (!constantTimeEqual(payload.nonce, transaction.nonce)) {
  return { transaction, error: 'invalid_nonce' };
}
if (payload.email_verified !== true
  && payload.email_verified !== 'true') {
  return { transaction, error: 'unverified_email' };
}
~~~

The conditional rejects missing or mismatched claims before a local identity is returned. The callback then uses the verified subject to find a linked local account or insert a new mapping only for the already-authenticated user who started linking.

The controller binds link completion to the same active user and exact session token that initiated the flow. It rejects a changed session, a mapping owned by another user, a second Google identity for the same local user, and database uniqueness conflicts.

## Endpoints

All paths below are prefixed by /api.

| Method and path | Required access | Purpose |
| --- | --- | --- |
| GET /auth/google/status | Public | Return enabled true/false for UI availability. |
| GET /auth/google | Public | Begin login flow, set transaction cookie, redirect to Google. |
| GET /auth/google/callback | Public callback | Validate and consume callback, create local session or redirect with a public result. |
| POST /auth/google/link | Local session + CSRF + current password | Start link flow for the current local account. |
| GET /auth/google/connections | Local session | Return whether Google is linked and provider email/date. |
| POST /auth/google/unlink | Local session + CSRF + current password + confirmation | Remove the Google mapping. |

Link and unlink use X-CSRF-Token generated by GET /auth/csrf. Frontend useApi.apiWithCsrf fetches it and attaches it. The backend also checks that Origin exactly equals FRONTEND_ORIGIN.

### Unlink behavior

The user must confirm the action and re-enter the current password. If no Google mapping exists, the endpoint returns not found. The local password is preserved, so disconnecting Google does not delete the local account. The current users schema requires a password_hash, and the UI states the user can still sign in with the local password.

## Project files involved

- backend/src/services/googleOAuthService.js: Google client, scopes, random values, transaction storage/consume, code exchange, ID-token validation.
- backend/src/controllers/googleAuthController.js: status, login start, link start, callback, connection response, unlink.
- backend/src/routes/auth.js: registers OAuth endpoints and access middleware.
- backend/src/config/env.js: reads/validates OAuth and frontend origin configuration.
- backend/src/models/migrations/001_google_auth.js: creates mapping/transaction tables and indexes.
- backend/src/middleware/csrf.js: session-derived token, exact Origin, constant-time comparison.
- backend/src/services/sessionService.js: local JWT and cookie helpers.
- frontend/pages/login.vue: password and Google login UI and result messages.
- frontend/pages/settings/index.vue: connected-account status, password confirmation, link/unlink calls.
- frontend/composables/useApi.ts and useAuth.ts: credentialed fetch, CSRF helper, local session state.
- frontend/components/GoogleMark.vue and frontend/public/google-g-logo.png: button mark.
- backend/test/google-auth.test.js: mocks provider and uses a temporary SQLite database.

## Common setup errors

- Invalid Origin: JavaScript origins cannot include callback paths. Keep the origin and redirect URI in their separate fields.
- Button disabled: backend status is false if client ID, client secret, callback validation, or production HTTPS requirements fail.
- Local IP used instead of localhost: the configured origin, callback, and cookies use localhost. A LAN IP is a different browser origin and cookie host. Use localhost consistently for local testing.
- not_linked: the Google subject has no local mapping. Sign in by password and link it from Settings. Matching email does not auto-link.
- cancelled: the user denied or closed the Google consent flow.
- expired_transaction or invalid_transaction: restart from the same browser tab/session; the state is short-lived and single-use.
- account_unavailable: the linked local account is inactive or missing.
- already_linked: that Google identity belongs to another local account.
- session_changed: the local session used to begin account linking is no longer the same.
- Google Authenticator: this is Google's time-based one-time-password app for MFA codes. It is not Google's OAuth sign-in page or the Google Auth Library used by this project.

## Verification status

Automated tests use a mocked Google OAuth client and temporary SQLite files. They cover PKCE URL construction, missing optional credentials, production HTTPS/Secure-cookie configuration, account linking, Google login, unknown/disabled users, CSRF and wrong-origin rejection, duplicate mappings, session changes, invalid claims, cancellation, expiry, unlink, and local session behavior.

The automated tests do not contact Google. A real account selection and consent flow has not been confirmed as part of the recorded validation. The project owner must test it manually using an authorized Google test user and the exact registered URLs. Do not put actual Client ID or Client Secret values in these docs or in frontend code.
