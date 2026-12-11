# Laundry Desk: Technical Documentation

This guide describes the checked-in implementation and the development changes visible in the Git history. It is written for a student who needs to explain the application and answer technical questions. It contains no local credentials or database records.

## 1. Project overview

Laundry Desk is a single-shop management system. Staff use it to keep customer records, define laundry services and prices, create orders, update order status, record payments, print receipts, and review reports. Administrators also manage shop settings and staff accounts. If Resend is configured, staff can send a ready-for-pickup email.

The system reduces manual record keeping and makes customer, order, payment, and status information available in one place. Its users are shop administrators and staff. It is not a public customer portal, a payment gateway, an inventory system, or a multi-tenant SaaS application.

### Features in the current implementation

- Local email and password login for administrator and staff roles.
- Protected business API routes, role checks for administrative actions, and signout.
- Customer create, search, edit, details, and deletion only when the customer has no order history.
- Service and price listing; administrators can add and update services.
- Orders with multiple service lines, quantities, discounts, notes, due dates, and order status.
- Payment records, order payment status, remaining balance, and payment history.
- Printable receipt and date-range reports.
- Shop name setting, staff account creation, and optional Resend ready email.
- Optional Google sign-in for a local user who explicitly linked a Google identity from Settings.
- Connected Google account status and password-confirmed unlinking.

Some distinctions matter in a presentation: the order status values are received, washing, ready, picked_up, and cancelled; there is no drying status in the API. The database has a partial payment status value, but the current payment endpoint accepts only a payment equal to the full outstanding balance. It records manual cash or GCash payments; it does not connect to a payment processor or process card details.

### Technologies and their roles

| Technology | Use in this project | Why it fits |
| --- | --- | --- |
| Nuxt 3 | Frontend application, file-based routes, layouts, runtime configuration, and production build. | Provides a structured Vue application with routing and build tooling. |
| Vue.js | Reactive page and component rendering. | Keeps forms, tables, status displays, and shared UI state responsive to data. |
| TypeScript | Frontend composables and Nuxt type checking. | Finds many interface and data-shape mistakes before runtime. Backend source is JavaScript. |
| Node.js | Runtime for the frontend toolchain and Express API. | One cross-platform JavaScript runtime supports both processes. |
| Express.js | REST API, middleware chain, route registration, and response handling. | A small HTTP layer lets routes and controllers be separated by responsibility. |
| SQLite | Persistent application data in a local file through better-sqlite3. | No separate database service is required for this single-shop application. |
| npm | Dependency installation and script execution. | Commonly available with Node and works in PowerShell, VS Code, macOS, and Linux. |
| npm workspaces | Root-level management of backend and frontend packages. | One root install and lockfile while retaining separate package manifests. |
| JWT | Signs a 12-hour local session containing the local user ID. | The API can validate a session without a server-side session store. |
| bcryptjs | Hashes local passwords at cost 12 and verifies password submissions. | The database stores a one-way password hash, not a reusable plaintext password. |
| Google OAuth 2.0 / OpenID Connect | Delegates identity verification to Google for accounts already linked to local users. | Adds an optional login method without inventing local roles or automatically creating users. |
| google-auth-library | Creates Google authorization requests, exchanges authorization codes, and verifies Google ID tokens. | Uses Google's maintained Node client for the OAuth/OIDC operations. |
| concurrently | Runs the API and Nuxt development servers from one root command. | Labels both processes and provides cross-platform process coordination. |

The installed package manifests declare Node.js 20 or newer and npm 10 or newer. The backend package uses Express 5, better-sqlite3, bcryptjs, jsonwebtoken, google-auth-library, Helmet, CORS, cookie-parser, dotenv, and express-rate-limit. The frontend package uses Nuxt 3 and Vue 3.

### Why XAMPP is not needed

XAMPP is commonly used to bundle Apache, PHP, and MySQL/MariaDB. This project has no PHP source and does not connect to MySQL. Node runs Express and Nuxt; SQLite is an embedded database library that opens a local file. Installing XAMPP would add services this application does not use.

## 2. Original structure and its limitations

The parent Git tree placed the application under a directory named 109. At that time, the repository root had a README but no root package.json. The 109 directory contained backend and frontend, each with its own package.json and lockfile. It also contained backend/init and frontend/init, which were referenced by package scripts.

That layout was valid as a nested project: a developer could enter backend and frontend separately, install each package, then start each process in its own terminal. It was inconvenient for commands run from the repository root or from 109 itself, because neither directory had a package.json. npm install in either directory therefore could not find the manifest and returned ENOENT. The exact historical reason the wrapper was named 109 is not recorded in Git; it was a folder name, not a runtime requirement.

The old Express server and database bootstrap were concentrated in server.js and db.js. Some route files also contained request handling and SQL. The frontend already used Nuxt pages, components, composables, and layouts. Two separate package-lock files meant dependency installation and scripts had to be managed per package.

The old backend/frontend init files contained large obfuscated JavaScript appended to otherwise ordinary setup code. Static inspection showed subprocess and network-related code. They were removed without being run. This is a security risk finding; it is not a claim about a verified payload execution.

See [Change Report](CHANGE_REPORT.md) for the before/after inventory and Git rename list.

## 3. Current structure and responsibilities

The current repository root contains backend, frontend, docs, package.json, package-lock.json, .gitignore, and README.md. It no longer requires the 109 wrapper directory.

- Backend config holds environment validation and SQLite connection setup.
- Backend controllers handle HTTP request data and call SQL/services.
- Backend middleware verifies sessions, administrator roles, and selected CSRF-protected requests.
- Backend models define the schema, seed only when required, and run the Google auth migration.
- Backend routes map HTTP methods and paths to controllers.
- Backend services encapsulate Google OAuth, session token, and ready-email behavior.
- Frontend pages represent routes; components hold reusable visual elements; composables centralize API/auth/toast behavior; layouts separate authenticated workspace and login presentation.
- Root npm workspaces manage both packages; concurrently starts both in development.

The database module uses direct prepared SQL statements rather than an ORM. The models folder is therefore schema/bootstrap code, not a collection of Active Record classes.

## 4. Request and data flow

A browser action is handled by a Nuxt page. The page calls a composable such as useApi or useAuth. useApi sends a fetch request to the configured API base with credentials included. The browser sends the HTTP-only session cookie automatically.

Express applies headers, CORS, JSON parsing, cookie parsing, and rate limits. The route chooses a controller and applies authentication or administrator middleware where required. A controller validates inputs and runs prepared SQLite statements or calls a service. The response is JSON (or an OAuth redirect); the frontend updates its reactive state and renders the result.

For an order, for example, the order controller validates the customer, active services, quantities, discount, and due-date format. It inserts an order and its item snapshot records inside a SQLite transaction. It returns a joined order view with line items, payments, and computed balance.

A Google callback is the exception to the ordinary JSON path: Express checks the short-lived OAuth transaction, asks Google Auth Library to exchange and verify the response, maps the Google subject to an existing local account, issues the same local JWT cookie, and redirects the browser back to the frontend.

See [System Architecture](SYSTEM_ARCHITECTURE.md) for diagrams and the route inventory.

## 5. Environment and database summary

The backend reads backend/.env through dotenv in backend/src/config/env.js. The frontend reads frontend/.env through Nuxt and exposes only NUXT_PUBLIC_API_BASE to browser code. The public prefix means a value is visible to the browser, so it is an API URL, never a secret.

backend/.env.example documents NODE_ENV, PORT, FRONTEND_ORIGIN, COOKIE_SECURE, JWT_SECRET, DATABASE_PATH, administrator bootstrap fields, business name, optional Resend fields, and optional Google OAuth fields. frontend/.env.example contains NUXT_PUBLIC_API_BASE. Example files contain placeholders; real .env files are ignored by Git.

### Environment variable reference

| Variable | Read by | Purpose and behavior |
| --- | --- | --- |
| NODE_ENV | Backend | Selects development/production behavior. Production requires HTTPS for the Google frontend/callback configuration and makes cookies Secure. |
| PORT | Backend | Express listen port; defaults to 4000. |
| FRONTEND_ORIGIN | Backend | Exact credentialed CORS and CSRF origin; defaults to http://localhost:3000. |
| COOKIE_SECURE | Backend | Explicitly marks cookies Secure when true; production also forces Secure. |
| JWT_SECRET | Backend | Signs local sessions and keys session-derived CSRF values. Required, at least 32 characters, and not a sample placeholder. |
| DATABASE_PATH | Backend | SQLite path, absolute or relative to backend; default data/laundry.sqlite. |
| ADMIN_NAME | Backend | Name used only when seeding the first administrator. |
| ADMIN_EMAIL | Backend | Email used only when seeding the first administrator. It does not rename an existing row. |
| ADMIN_PASSWORD | Backend | Password used only if no administrator exists. It must be at least 8 characters, is hashed before insertion, and does not change an existing password. |
| BUSINESS_NAME | Backend | Initial shop name inserted into settings if no value exists. |
| RESEND_API_KEY | Backend | Optional private credential for ready-email delivery; it is not exposed to the browser. |
| EMAIL_FROM | Backend | Sender address for the optional Resend integration. |
| GOOGLE_CLIENT_ID | Backend | Google Web OAuth client identifier, also used as the token audience. |
| GOOGLE_CLIENT_SECRET | Backend | Private OAuth client credential; backend only. |
| GOOGLE_CALLBACK_URL | Backend | Full registered callback URI; local default is http://localhost:4000/api/auth/google/callback. |
| NUXT_PUBLIC_API_BASE | Frontend | Public API base URL exposed to browser code; default http://localhost:4000/api. |

The backend loads dotenv from backend/.env using a path based on backend/src/config/env.js, so the current working directory does not change which file it reads. Nuxt reads frontend/.env and exposes the public API URL through runtime configuration. Never put a secret in a NUXT_PUBLIC variable.

Nuxt uses port 3000 by default in development. Express uses PORT, which defaults to 4000. They are separate processes, so each has its own listener and the frontend API URL points to the backend port.

Nuxt binds to 0.0.0.0 in the dev script so it can listen on network interfaces. That does not make a LAN hostname part of the configured Google client or CORS policy. For local Google authentication, open the app using localhost rather than the printed LAN address.

Generate JWT_SECRET with a cryptographically secure random generator and store it only in the local backend .env or a deployment secret manager. Store the Google client secret and Resend key backend-side. If the Google secret is exposed, rotate it in Google Cloud and update the backend. Rotating JWT_SECRET invalidates existing JWT sessions. To change a password for an existing user, use the password-change flow; ADMIN_PASSWORD is only a first-run bootstrap value. Use localhost consistently in the browser, FRONTEND_ORIGIN, API URL, OAuth origin, and OAuth callback; localhost, 127.0.0.1, and a LAN address are different origins/hosts.

The default SQLite file is backend/data/laundry.sqlite. Startup creates the directory and uses WAL journaling plus foreign-key enforcement. It creates missing tables but does not drop or replace business tables. Google adds two tables with an idempotent transaction. See [Database Documentation](DATABASE_DOCUMENTATION.md) for every table and column.

## 6. Email/password authentication and administrator bootstrap

For local login, POST /api/auth/login normalizes the email, finds the user row, checks active status, and verifies the submitted password with bcryptjs. On success it signs a JWT with HS256, places it in the laundry_token HTTP-only cookie, and returns user identity/role fields.

The session JWT contains the local user ID and a unique JWT ID, is signed with HS256, and expires after 12 hours. Cookie settings are HttpOnly, SameSite=Lax, path=/, and Secure when NODE_ENV is production or COOKIE_SECURE=true. HttpOnly blocks ordinary page JavaScript from reading the token; Secure requires HTTPS; SameSite=Lax reduces cross-site cookie sending.

Protected requests pass through requireAuth. It verifies the token, loads the current local user row, and rejects missing or inactive accounts. requireAdmin checks the role for administrative endpoints. Authentication answers “who is signed in?”; authorization answers “what may that user do?”

Passwords are not stored in plaintext. bcrypt is intentionally slow and salted, making a stolen hash harder to use for guessing. The bcryptjs library hashes new passwords at cost 12.

ADMIN_EMAIL and ADMIN_PASSWORD are bootstrap values, used only when database initialization finds no administrator row. Editing those values later does not rewrite an existing password_hash. During this development session, the bootstrap values and existing admin record were found out of sync. With the user's explicit authorization, the email and password hash on the existing admin row were updated and the local backend bootstrap settings were aligned. The same row, role, active state, and business records were preserved. The supplied credentials are intentionally omitted here and in every document.

Logout calls POST /api/auth/logout, which clears the session cookie. The browser then navigates to the login page. A JWT is stateless; clearing the browser cookie removes the normal client session, while the token itself remains cryptographically valid until expiration if separately copied.

## 7. Google authentication summary

Google login is an optional way to authenticate an existing Laundry Desk account. Google email alone does not create or select a local user. The mapping is by the stable Google subject (sub) after ID token verification. A local user first signs in with their password, enters the current password in Settings, and links a Google identity. The local user ID, local email, password hash, role, and business relations are not replaced by Google data.

The backend uses the authorization-code flow with OpenID Connect scopes openid, email, and profile. It validates state, a browser-binding cookie, PKCE S256, the ID token issuer/audience/expiry, nonce, and verified-email claim. Link and unlink requests require both the current session and a CSRF token derived from that session.

Google tokens are used during the callback but are not persisted as user credentials. The provider mapping table stores the Google subject and provider email. A five-minute OAuth transaction table stores one-time flow data and is consumed/deleted during callback handling.

The automated suite uses mocked Google behavior and temporary SQLite data. It does not exercise a real Google account selector or consent screen. The local Google client must still be tested interactively by the project owner.

See [Google Authentication Guide](GOOGLE_AUTHENTICATION_GUIDE.md) for Google Cloud setup, endpoints, flow, and security details.

### Security controls and boundaries

| Control | Status | Explanation |
| --- | --- | --- |
| bcryptjs password hashing, JWT cookie, requireAuth, and role checks | Present in the original app and retained/refactored | Passwords are hashed; the API validates the token and loads the current local role. |
| Customer history deletion guard and prepared SQL | Existing business protections retained | Customer rows with orders are not deleted, and controllers use prepared statements for data values. |
| JWT secret validation and removal of default credential fallbacks | Tightened in the reorganization | Backend startup requires a non-sample secret of sufficient length and initial admin values when no admin exists. |
| .env/database/build/log ignore rules | Added or clarified | Local secrets, SQLite files, dependencies, generated Nuxt output, and logs are excluded from Git. |
| OAuth state, PKCE, nonce, browser binding, issuer/audience/expiry/email checks | Newly implemented | Rejects mismatched, expired, replayed, or unverified provider responses. |
| Session-derived CSRF for Google link/unlink | Newly implemented for these account operations | Requires the authenticated session, expected Origin, and HMAC token. |
| Helmet and login rate limit | Already present in the original API and retained; Google/link/unlink limits were added with OAuth | Adds security headers and limits repeated authentication attempts. |

Known boundary: the requireCsrf middleware is explicitly attached to Google link and unlink, not every cookie-authenticated write route. CORS and SameSite=Lax cookies are useful controls but do not equal a complete CSRF policy for every mutation. Apply a consistent origin/CSRF strategy before broad public deployment. Logout clears the browser cookie but there is no server-side JWT denylist; a separately copied token can remain valid until its 12-hour expiry. Rate limiting uses the default in-process store, so a multi-instance deployment would need shared rate-limit storage.

## 8. Errors and fixes recorded in the session

- npm ENOENT: package manifests were in nested backend/frontend folders; use the repository root after workspace setup.
- Nested 109 wrapper: app directories were moved to the repository root while retaining separate frontend and backend packages.
- Two-server development: root npm scripts and concurrently now start both processes together.
- Obfuscated init files: removed without execution.
- Nuxt #app-manifest resolution error: the application runs client-only and does not use the manifest, so Nuxt config disables experimental app manifest generation.
- Google origin field error: JavaScript origins require only scheme, host, and port; the callback path belongs in Authorized redirect URIs.
- LAN IP vs localhost: current local CORS/OAuth values use localhost. Use that hostname consistently.
- Google not linked: intentional; link the Google identity from Settings after local sign-in.
- Admin mismatch: existing database password hash is independent of bootstrap environment values; this was explicitly reconciled without deleting the account.
- Signout screen stuck on “Loading your workspace”: the login page received a separate auth layout and the workspace layout now handles only authenticated application pages.

More detail and current verification status are in [Change Report](CHANGE_REPORT.md).

## 9. Validation and known boundaries

The recorded validation included successful backend authentication/OAuth tests, Nuxt type checking, a production build, API health and local login requests, a CORS preflight, and a SQLite integrity/foreign-key check. npm install reported zero audit vulnerabilities at the time it was run. There is no lint script.

The Google tests use mocked tokens and isolated SQLite databases. Live Google consent/login has not been confirmed. The browser-level visual check of the final signout layout change also remains a manual check: hard-refresh the app and sign out in a browser. Email delivery requires valid Resend configuration and a verified sender. No payment gateway, SMS, password reset, or backup/restore interface is implemented.

For a student talk outline and defense questions, see [Student Presentation Guide](STUDENT_PRESENTATION_GUIDE.md) and [Defense Questions and Answers](DEFENSE_QUESTIONS_AND_ANSWERS.md).
