# Change Report

## Scope and evidence

The implementation comparison below uses the original tree at the parent of the current source commit and the current repository tree. Git identifies many same-content files as renames from 109/ to the repository root. Git does not store a special “move” event; the rename detection is based on file similarity.

The .git directory and existing history were retained. No repository reinitialization was performed. Git can compare the original nested paths to the current root paths. The documentation files and README update in this task are working-tree changes; no new commit or push was made.

The source reorganization and Google authentication are part of the existing project history. This documentation task creates the seven files under docs/ and expands the root README into a project setup and operations guide. No application logic, database records, environment secrets, or package dependencies were changed for this documentation task. No new commit or push was made for it.

## Before and after

| Component | Original implementation | Updated implementation | Reason | Benefit | Verification |
| --- | --- | --- | --- | --- | --- |
| Repository root | App source nested in 109/; root had no workspace manifest. | backend/ and frontend/ are directly under the Git root. | Remove the extra navigation level and make root commands possible. | Clear project root; preserves separate applications. | Git detects numerous 109/ to root renames. |
| Frontend/backend packages | Independent manifests and lockfiles; run installs inside each package. | Workspace manifests remain in each package; root package.json and one root package-lock.json manage them. | Make installation and scripts consistent. | One npm install, reproducible dependency resolution, convenient root scripts. | npm scripts, typecheck, build, backend tests passed. |
| Dependency compatibility | No Google identity client was present. | google-auth-library 10.9.1 is used with the project’s declared Node.js 20+ engine range. | Keep the backend compatible with its declared runtime. | Adds Google identity support without requiring a newer Node major. | Install completed; npm install reported zero audit findings at that time. |
| Development startup | Start API and Nuxt separately in different package directories. | Root dev script uses concurrently and npm workspace scripts. | Reduce manual process setup. | One command starts both; processes have labels and Windows-compatible coordination. | Both servers previously started on ports 4000 and 3000. |
| Backend organization | server.js/db.js and route handlers carried more responsibilities together. | app/server, config, controllers, middleware, models/migrations, routes, and services have separate roles. | Make request flow and database setup easier to reason about. | Smaller responsibilities and easier isolated tests. | API health/login and backend tests. |
| Configuration | Backend used process environment defaults; root examples were absent. | backend/.env.example, frontend/.env.example, centralized backend config, root ignore rules. | Make configuration explicit while keeping secrets local. | Easier setup and lower risk of committing credentials or databases. | Local env names reviewed; secret values omitted. |
| Initializer files | backend/init and frontend/init were invoked by old package scripts. They contained large obfuscated appended code. | Both files and their invoking scripts were removed/replaced. | Static inspection found opaque subprocess/network-related code. | Removes untrusted startup code before it is executed. | Confirmed absent in current tree; they were inspected, not run. |
| SQLite setup | DB schema and seed code lived in db.js. | config/database.js manages connection; models/database.js defines schema and safe bootstrap; migrations are separate. | Separate file-path setup from schema/bootstrap logic. | Easier to follow data initialization; foreign keys and WAL set centrally. | SQLite integrity check passed; no foreign-key violations. |
| Google identity storage | No local Google identity mapping or OAuth transaction tables. | Idempotent migration adds user_auth_providers and oauth_transactions. | Support linked Google sign-in without replacing users or auto-registering people. | Keeps local account IDs and roles authoritative. | Migration idempotence and data-preservation assertions in tests. |
| Google authentication | Password sign-in only. | Authorization-code/OIDC flow, code verifier, state, nonce, browser binding, ID token checks, callback mapping. | Add optional Google login for explicitly linked local accounts. | Avoids email-based account takeover or role assignment. | Mocked OAuth test suite passes; live consent remains unverified. |
| Google account linking | No connected-account UI. | Settings supports password-confirmed linking, status, and unlinking. | Let an existing user authorize a Google identity deliberately. | Separate link and login intents; preserve local account. | Mock tests cover link, duplicate, wrong-password, CSRF, and unlink outcomes. |
| Login/signout UI | Login shared the workspace layout. | Dedicated auth layout; signout clears client state and replaces history on the login route. | The login screen could remain behind the workspace loading view after signout. | Login rendering is independent of authenticated workspace loading. | Typecheck/build passed; final visual browser check remains manual. |
| Nuxt dev manifest | Nuxt dev output could not resolve #app-manifest in Vite. | Nuxt config sets experimental.appManifest false for this client-only app. | This app does not use that manifest; the dev alias failed to resolve. | Removes the reported pre-transform error. | Production build and typecheck passed; dev route returned HTTP 200. |
| Admin bootstrap | Config values could be mistaken for live account credentials. Existing rows are not rewritten by seeding. | Existing admin record was explicitly updated after user authorization; bootstrap env aligned. | A stored bcrypt hash did not match the desired bootstrap password. | One existing account retained its ID, role, active state, and related records. | Local login returned HTTP 200; SQLite integrity and foreign-key checks passed. |
| Security defaults | Some protections already existed; the original middleware used a development fallback JWT secret. | Required strong JWT secret, HTTP-only session cookie, active-user reload, exact CORS origin, CSRF checks for link/unlink, Helmet, rate limits, OAuth validations. | Harden configuration and the new identity-linking operations. | Makes trust boundaries explicit and rejects invalid or replayed flows. | Automated tests cover several rejection paths; live Google flow remains manual. |

## Original layout

~~~text
repository/
├── README.md
└── 109/
    ├── README.md
    ├── backend/
    │   ├── init
    │   ├── package.json
    │   ├── package-lock.json
    │   └── src/
    │       ├── db.js
    │       ├── middleware/auth.js
    │       ├── routes/
    │       ├── server.js
    │       └── utils.js
    └── frontend/
        ├── init
        ├── package.json
        ├── package-lock.json
        ├── app.vue
        ├── assets/
        ├── components/
        ├── composables/
        ├── layouts/
        ├── pages/
        └── nuxt.config.ts
~~~

The original frontend pages already followed Nuxt’s file-based page convention. The main limitations were the extra wrapper, split package management, and backend responsibility boundaries. The original structure could still run when commands were executed from the individual package folders.

The exact original frontend page files were customers/index.vue, index.vue, login.vue, orders/[id].vue, orders/index.vue, orders/new.vue, receipt/[id].vue, reports/index.vue, services/index.vue, and settings/index.vue. The original backend routes were auth.js, customers.js, dashboard.js, orders.js, and services.js. Each application had its own package.json and package-lock.json; there was no manifest in the repository root or the 109 wrapper itself. The old backend and frontend development/build scripts first invoked their local init file, then launched Express or Nuxt.

The original setup was run in two terminals: enter 109/backend, copy its .env.example to .env, run npm install, then npm run dev; in a second terminal enter 109/frontend, copy its .env.example to .env, run npm install, then npm run dev. Running npm install from the repository root or 109 wrapper could not find a package.json and returned ENOENT. Running it inside either application folder was valid.

## Current directory structure

~~~text
laundry_IT109/
├── backend/
│   ├── data/                         # Local, ignored SQLite database
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/migrations/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── app.js
│   │   ├── server.js
│   │   └── utils.js
│   ├── test/
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── assets/css/
│   ├── components/
│   ├── composables/
│   ├── layouts/
│   ├── pages/
│   ├── public/
│   ├── .env.example
│   ├── app.vue
│   ├── nuxt.config.ts
│   ├── package.json
│   └── tsconfig.json
├── docs/
├── .gitignore
├── package.json
├── package-lock.json
└── README.md
~~~

Expanded current file map:

~~~text
backend/
  .env.example
  package.json
  test/google-auth.test.js
  src/
    app.js
    server.js
    utils.js
    config/database.js
    config/env.js
    controllers/authController.js
    controllers/customerController.js
    controllers/dashboardController.js
    controllers/googleAuthController.js
    controllers/orderController.js
    controllers/serviceController.js
    middleware/auth.js
    middleware/csrf.js
    models/database.js
    models/migrations/001_google_auth.js
    routes/auth.js
    routes/customers.js
    routes/dashboard.js
    routes/orders.js
    routes/services.js
    services/googleOAuthService.js
    services/readyEmailService.js
    services/sessionService.js
frontend/
  .env.example
  app.vue
  nuxt.config.ts
  package.json
  tsconfig.json
  assets/css/main.css
  components/GlobalToast.vue
  components/GoogleMark.vue
  composables/useApi.ts
  composables/useAuth.ts
  composables/useToast.ts
  layouts/auth.vue
  layouts/default.vue
  pages/customers/index.vue
  pages/index.vue
  pages/login.vue
  pages/orders/[id].vue
  pages/orders/index.vue
  pages/orders/new.vue
  pages/receipt/[id].vue
  pages/reports/index.vue
  pages/services/index.vue
  pages/settings/index.vue
  public/google-g-logo.png
docs/
  CHANGE_REPORT.md
  DATABASE_DOCUMENTATION.md
  DEFENSE_QUESTIONS_AND_ANSWERS.md
  GOOGLE_AUTHENTICATION_GUIDE.md
  STUDENT_PRESENTATION_GUIDE.md
  SYSTEM_ARCHITECTURE.md
  TECHNICAL_DOCUMENTATION.md
.gitignore
package.json
package-lock.json
README.md
~~~

backend/data/laundry.sqlite and actual .env files are local ignored files when present; they are intentionally absent from the tracked tree above.

## Git change inventory: implementation comparison

Git reported the following path moves/renames by content similarity:

- backend/package.json ← 109/backend/package.json
- backend/src/controllers/customerController.js ← 109/backend/src/routes/customers.js
- backend/src/controllers/dashboardController.js ← 109/backend/src/routes/dashboard.js
- backend/src/controllers/orderController.js ← 109/backend/src/routes/orders.js
- backend/src/controllers/serviceController.js ← 109/backend/src/routes/services.js
- backend/src/utils.js ← 109/backend/src/utils.js
- frontend/app.vue, assets/css/main.css, components/GlobalToast.vue, composables/useAuth.ts, composables/useToast.ts, layouts/default.vue, nuxt.config.ts, and package.json ← their matching 109/frontend paths
- frontend/pages/customers/index.vue, pages/index.vue, pages/orders/[id].vue, pages/orders/index.vue, pages/orders/new.vue, pages/receipt/[id].vue, pages/reports/index.vue, and pages/services/index.vue ← their matching 109/frontend paths
- root package-lock.json ← 109/frontend/package-lock.json, rewritten to describe all workspaces

The files above were moved and modified during the reorganization; Git's similarity percentage reflects the amount of content retained. The root README was also rewritten. The full path list above and the created/removed lists below are the implementation inventory from the source comparison.

### New implementation files

- Root .gitignore and package.json.
- backend/.env.example.
- backend/src/app.js; config/database.js and config/env.js.
- backend/src/controllers/authController.js and googleAuthController.js.
- backend/src/middleware/auth.js and csrf.js.
- backend/src/models/database.js and models/migrations/001_google_auth.js.
- backend/src/routes/auth.js, customers.js, dashboard.js, orders.js, and services.js.
- backend/src/services/googleOAuthService.js, readyEmailService.js, and sessionService.js.
- backend/test/google-auth.test.js.
- frontend/.env.example, components/GoogleMark.vue, composables/useApi.ts, layouts/auth.vue, pages/login.vue, pages/settings/index.vue, public/google-g-logo.png, and tsconfig.json.

### Removed original paths

- 109/README.md.
- 109/backend/init, 109/backend/package-lock.json, 109/backend/src/db.js, 109/backend/src/middleware/auth.js, 109/backend/src/routes/auth.js, and 109/backend/src/server.js.
- 109/frontend/init, 109/frontend/package-lock.json, 109/frontend/composables/useApi.ts, 109/frontend/pages/login.vue, 109/frontend/pages/settings/index.vue, and 109/frontend/tsconfig.json.

The root README provides setup, environment, database, development, and production guidance and links to these documentation files: docs/TECHNICAL_DOCUMENTATION.md, docs/CHANGE_REPORT.md, docs/SYSTEM_ARCHITECTURE.md, docs/DATABASE_DOCUMENTATION.md, docs/GOOGLE_AUTHENTICATION_GUIDE.md, docs/STUDENT_PRESENTATION_GUIDE.md, and docs/DEFENSE_QUESTIONS_AND_ANSWERS.md.

## Root npm scripts

- npm install installs the root package and both declared workspaces, using one lockfile.
- npm run dev uses concurrently to start dev:backend and dev:frontend and stops its peer if one exits.
- npm run dev:backend and npm run dev:frontend start one workspace.
- npm run build builds Nuxt. Backend JavaScript is executed directly and has no compile step.
- npm run start runs the backend start script and the built Nuxt server.
- npm run start:backend and npm run start:frontend start one production process. npm run preview --workspace frontend invokes Nuxt's preview server after a frontend build.
- npm run typecheck runs Nuxt type checking.
- npm test runs Node’s backend test runner.
- npm audit is npm’s built-in audit command; it is not a custom package script.

## Development issues and status

| Issue | Cause or evidence | Resolution/status |
| --- | --- | --- |
| npm ENOENT | No manifest existed at the original repository root or 109 wrapper; manifests were deeper in backend and frontend. | Root workspace manifest added; run commands from repository root. |
| Nuxt #app-manifest Vite error | Vite failed to resolve the virtual alias during dev. | appManifest disabled because the application is client-only. |
| Google invalid origin | Origin field must not contain a path. | Frontend origin belongs in JavaScript origins; full API callback belongs in redirect URI list. |
| Google sign-in on LAN IP | Reported as unavailable or failing when the UI was opened through a local network address. The API base, configured CORS origin, callback, and OAuth cookie use localhost, so the browser Origin/host did not match. | Use localhost consistently for local OAuth. |
| Google account not linked | Callback subject had no provider mapping to a local user. | Expected behavior; sign in locally and link from Settings. |
| Admin bootstrap mismatch | Existing account hash was independent of later environment changes. | Updated the authorized existing account and matching local bootstrap settings without replacing the row. |
| Signout loader | Login and protected workspace shared the same layout state. | Login now uses auth layout; browser visual verification after hard refresh remains a manual follow-up. |
| Initializer files | Obfuscated appended JavaScript and subprocess/network indicators were found statically. | Removed before execution; the exact intended payload was not proven. |

## Verification record and remaining limits

Recorded successful checks:

- Backend test runner: all 4 top-level tests passed, 0 failed. The suite uses mocks and temporary SQLite databases.
- Nuxt typecheck passed.
- Nuxt production build passed.
- Local API health request returned HTTP 200.
- Local email/password login returned HTTP 200; secrets are not recorded here.
- Signout returned HTTP 200, issued a clearing cookie, and a subsequent /api/auth/me without a session returned HTTP 401.
- CORS preflight from the configured frontend origin returned HTTP 204.
- SQLite integrity_check returned ok and foreign_key_check returned no violations.
- npm install reported zero audit vulnerabilities at the time of installation. npm audit was not rerun during documentation work.
- No lint command is configured.

Not verified: a live Google account selection and consent flow, production deployment, Resend delivery with production credentials, and a final browser screenshot of the signout page after hard refresh. Do not describe these as completed tests.
