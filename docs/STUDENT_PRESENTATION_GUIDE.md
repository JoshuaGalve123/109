# Student Presentation Guide

Use this guide to explain the real implementation in plain English. Replace demo names and records with test data. Do not display private environment files, customer information, password fields, session cookies, or Google client secrets.

## Before the presentation

- Start from the repository root with npm run dev.
- Confirm the frontend at http://localhost:3000 and API health at http://localhost:4000/api/health.
- Use a demo database or back up the local SQLite file before adding demonstration records.
- Prepare a local administrator account without putting its password on a slide or recording.
- For a live Google demo, confirm the OAuth client, exact localhost URLs, consent screen, and test user beforehand. The recorded automated tests use mocks; live Google consent has not been confirmed in the project validation.
- If the live Google flow is not ready, demonstrate the account-linking UI and explain that automated tests simulate Google's response. Do not pretend that a mocked test is a live Google login.

## Two-minute project overview

> Laundry Desk is a web application for a single laundry shop. It helps staff manage customers, laundry services, orders, order status, payment records, receipts, and reports. Administrators can manage staff and shop settings.
>
> The frontend is built with Nuxt 3 and Vue. It sends requests to an Express API running on Node.js. The API validates each request and uses SQLite to store the data in a local file. The application uses npm workspaces, so one command installs and starts the frontend and backend.
>
> Users can sign in with an email and password. Passwords are stored as bcrypt hashes, and successful sign-in creates a signed JWT in an HTTP-only cookie. An optional Google sign-in is also available, but only after a signed-in user links a Google identity to an existing local account. This keeps the local user ID and role in control of permissions.
>
> The project was reorganized from a nested folder with separate package installs into a root workspace. Backend responsibilities were split into routes, controllers, services, middleware, configuration, and database models. We added an idempotent Google-auth migration and tests with a mocked provider and isolated SQLite data.
>
> The main limits are that this is a single-shop system, it does not connect to a payment gateway, and live Google consent still needs manual testing. The automated tests, type check, and production build passed.

## Five-minute technical explanation

### Minute 1: show the structure

Explain that the root package.json declares backend and frontend as npm workspaces. backend/package.json and frontend/package.json still declare the dependencies for their own applications. The root package-lock.json resolves the whole workspace.

Point out:

- frontend/pages contains routes.
- frontend/composables/useApi.ts and useAuth.ts centralize API and login behavior.
- backend/src/routes maps URLs to controller functions.
- backend/src/controllers validates input and implements the request use case.
- backend/src/models contains schema initialization and migrations.
- backend/src/services contains Google, session, and email integration code.

### Minute 2: describe one request

Use order creation. A page posts JSON through useApi with credentials included. Express parses JSON and reads cookies. requireAuth verifies the JWT and reloads the active user from SQLite. The controller validates customer, service, price, quantity, and discount values, then writes the order and its item snapshots in a SQLite transaction. The API sends JSON back and Vue updates the page.

### Minute 3: explain the database

Open a schema view in SQLite Viewer, not customer rows. Show customers, users, services, orders, order_items, and payments. Explain that orders refer to customers, order_items connect orders to service rows while storing a price/name snapshot, and payments refer to an order. Mention that SQLite is a file and needs no database server.

### Minute 4: explain login and authorization

Describe bcrypt comparison, JWT signing, the HTTP-only cookie, and requireAuth. Then distinguish administrator-only routes such as staff changes and service/setting writes. Authentication proves the local user is signed in. Authorization checks the role for a requested action.

### Minute 5: explain Google identity linking

Describe that a user first signs in locally, re-enters the current password in Settings, then consents to Google identity scopes. State, browser binding, PKCE, nonce, token verification, and a unique provider-subject key protect the flow. The verified Google subject maps to a local account; no account or role is created from email alone.

## Ten-minute demonstration script

| Time | Demonstration | What to say |
| --- | --- | --- |
| 0:00–0:45 | Show the app and API health URL. | “These are two Node processes: Nuxt serves the browser UI and Express serves the API.” |
| 0:45–1:30 | Sign in with a private demo account. | “The backend checks a bcrypt hash and returns an HTTP-only session cookie.” Do not show the typed password. |
| 1:30–2:15 | Show the dashboard. | “The page requests overview totals and recent orders through the API.” |
| 2:15–3:00 | Show customer search and a prepared demo customer. | “Customer records are stored in SQLite and linked to orders by a foreign key.” Avoid real customer data. |
| 3:00–3:45 | Show service list and prices. | “Staff can view active services; administrator role is required to change service pricing.” |
| 3:45–5:00 | Create a demo order with two service lines. | “The server recalculates amounts and inserts order plus item snapshots in one transaction.” Use fake data. |
| 5:00–5:45 | Change status and open order details. | “The status list is validated by the API and database constraint.” |
| 5:45–6:30 | Record the full remaining amount using cash or GCash. | “This version stores manual payment records; it is not a payment gateway.” |
| 6:30–7:00 | Open a printable receipt. | “The browser print flow uses the order and item snapshots.” |
| 7:00–7:45 | Show a date-range report and settings. | “The report reads orders and payments by date. Shop setting updates are admin-only.” |
| 7:45–8:30 | Show Connected Accounts in Settings. | “Linking asks for the current local password and a CSRF token before redirecting to Google.” |
| 8:30–9:30 | If live Google is pre-tested, link and log in with an approved test user. | If not pre-tested, do not attempt a live flow during grading. Explain that automated provider responses are mocked and the live consent step remains pending. |
| 9:30–10:00 | Sign out and return to login. | “The backend clears the cookie; the frontend uses a separate auth layout so the workspace loader does not block the login page.” |

Do not display an actual Google email if that is private. A test account is best. Google sign-in cannot be completed without a configured client and an authorized test account.

## Database walkthrough notes

The database is backend/data/laundry.sqlite. In SQLite Viewer, expand Tables and show only structure. Explain:

- users has local role and password_hash.
- customers contains shop customer information.
- orders points to a customer and records totals/status.
- order_items connects an order to services and stores historical price/name snapshots.
- payments records manual amount/method and the staff user.
- user_auth_providers maps a Google subject to one local user.
- oauth_transactions holds short-lived OAuth flow state and is consumed.
- settings and notification_logs support shop configuration and email history.

Avoid opening actual rows during a public presentation. Never show password_hash or environment files.

## Development challenges to explain

- The app source was nested under 109 while npm package manifests were in deeper folders; running npm at the wrong level caused ENOENT. Workspaces and a root manifest fixed the command location.
- The two old init files contained obfuscated code and were removed without execution.
- Nuxt Vite could not resolve #app-manifest in dev. Because the app is client-only and does not use that manifest, appManifest was disabled.
- Google JavaScript origins do not accept a callback path. The frontend origin and backend callback URI must be entered in separate Google settings.
- A LAN IP is a different origin and cookie host from localhost. The local config must be used consistently.
- A Google identity must be explicitly linked; an unlinked identity is rejected instead of creating an account.
- Changing ADMIN_PASSWORD does not rewrite an existing bcrypt hash. The existing record was updated only after explicit authorization.
- The login page once remained under the workspace loading view on signout. It now has a dedicated auth layout; type checking and the production build passed, while final browser display should still be manually checked after a hard refresh.

## Closing statement

> This project separates the user interface, API, data storage, and identity-provider flow. It preserves the local account as the source of roles and business ownership. The automated checks pass for the tested code paths, and the remaining manual work is to confirm live Google consent and the final browser signout experience.

See [Defense Questions and Answers](DEFENSE_QUESTIONS_AND_ANSWERS.md) for practice questions.
