# Laundry Desk Management System

Laundry Desk is a single-shop application for managing customers, laundry services, orders, order status, payment records, receipts, reports, and optional ready-for-pickup email. It has a Nuxt 3 frontend, an Express API, and a local SQLite database.

## Technology stack

- Frontend: Nuxt 3, Vue 3, and TypeScript
- Backend: Node.js and Express.js
- Database: SQLite using better-sqlite3
- Package management: npm workspaces
- Authentication: local email/password sessions and optional Google sign-in for a linked local account

XAMPP, Apache, PHP, MySQL, and phpMyAdmin are not required.

## Repository structure

~~~text
laundry_IT109/
|-- backend/
|   |-- data/                 # Local SQLite file; created as needed and ignored by Git
|   |-- src/
|   |   |-- config/
|   |   |-- controllers/
|   |   |-- middleware/
|   |   |-- models/migrations/
|   |   |-- routes/
|   |   |-- services/
|   |   |-- app.js
|   |   `-- server.js
|   |-- test/
|   |-- .env.example
|   `-- package.json
|-- frontend/
|   |-- assets/css/
|   |-- components/
|   |-- composables/
|   |-- layouts/
|   |-- pages/                # Nuxt file-based pages
|   |-- public/
|   |-- .env.example
|   |-- app.vue
|   |-- nuxt.config.ts
|   `-- package.json
|-- docs/
|-- .gitignore
|-- package.json              # Workspace scripts
|-- package-lock.json         # Shared lockfile
`-- README.md
~~~

Local environment files and the SQLite database are not tracked in this structure.

## Requirements

- Node.js 20 or newer
- npm 10 or newer
- Windows PowerShell, macOS, or Linux
- VS Code or another code editor

XAMPP, Apache, PHP, MySQL, and phpMyAdmin are not required. Node runs both application processes, and SQLite stores data in a local file.

## First-time setup

Install Git, Node.js 20 or newer, and npm 10 or newer. Clone the repository, replacing the placeholder with the repository URL:

~~~powershell
git clone REPLACE_WITH_REPOSITORY_URL laundry_IT109
Set-Location laundry_IT109
~~~

From the repository root in PowerShell, create each local file only if it does not already exist, so existing settings are preserved:

~~~powershell
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
if (!(Test-Path frontend/.env)) { Copy-Item frontend/.env.example frontend/.env }
~~~

Edit backend/.env before the first run. Set a private administrator name, email, and password. Set JWT_SECRET to a new random value of at least 32 characters. You can generate one locally with:

~~~powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
~~~

Copy the generated value directly into backend/.env. Keep both .env files private. Do not paste their contents into screenshots, documentation, or GitHub.

Install the workspaces and start the app:

~~~powershell
npm install
npm run dev
~~~

Open http://localhost:3000. The API runs at http://localhost:4000, and its health check is http://localhost:4000/api/health.

On first startup with a new database, the backend creates the schema, seeds an administrator from the backend environment settings, and inserts starter services. Those bootstrap settings do not overwrite an existing administrator or existing business records.

## Environment configuration

The backend reads settings from backend/.env. The frontend reads frontend/.env. Start with the example files above. Key variables are:

| Variable | Application | Purpose |
| --- | --- | --- |
| PORT | Backend | Express port; default 4000. |
| FRONTEND_ORIGIN | Backend | Exact credentialed CORS origin; default http://localhost:3000. |
| JWT_SECRET | Backend | Private session signing key; use a random value of at least 32 characters. |
| DATABASE_PATH | Backend | SQLite location; default backend/data/laundry.sqlite. |
| ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD | Backend | Initial administrator bootstrap values only. |
| GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_CALLBACK_URL | Backend | Optional Google OAuth settings; the client secret stays private. |
| RESEND_API_KEY, EMAIL_FROM | Backend | Optional ready-email settings; the API key stays private. |
| NUXT_PUBLIC_API_BASE | Frontend | Public API URL exposed to the browser; never place a secret here. |

Use localhost consistently for the browser URL, API URL, CORS origin, and Google OAuth settings. For production, configure the real origin and HTTPS, and store secrets in deployment environment settings rather than Git.

Google sign-in is optional. See [Google Authentication Guide](docs/GOOGLE_AUTHENTICATION_GUIDE.md) for Google Cloud setup and account linking.

## Common commands

~~~powershell
npm run dev
npm run dev:frontend
npm run dev:backend
npm run build
npm run start
npm run start:backend
npm run start:frontend
npm run preview --workspace frontend
npm run typecheck
npm test
npm audit
~~~

The root dev command starts both applications. Run npm run build before npm run start; start uses the generated Nuxt production server. The backend is plain JavaScript and has no compile step. There is no lint script configured.

## Production build and start

From the repository root, install dependencies, build Nuxt, then start the backend and frontend together:

~~~powershell
npm install
npm run build
npm run start
~~~

For separate services or process managers, use npm run start:backend and npm run start:frontend individually. The backend has no separate compile step. Set production environment values and HTTPS before exposing the application.

## Database

The default database path is backend/data/laundry.sqlite. It is created automatically and excluded from Git. Back up the database file before making manual data changes. Keep SQLite write-ahead log sidecar files with the database while the backend is running.

## Documentation

- [Technical Documentation](docs/TECHNICAL_DOCUMENTATION.md)
- [Change Report](docs/CHANGE_REPORT.md)
- [System Architecture](docs/SYSTEM_ARCHITECTURE.md)
- [Database Documentation](docs/DATABASE_DOCUMENTATION.md)
- [Google Authentication Guide](docs/GOOGLE_AUTHENTICATION_GUIDE.md)
- [Student Presentation Guide](docs/STUDENT_PRESENTATION_GUIDE.md)
- [Defense Questions and Answers](docs/DEFENSE_QUESTIONS_AND_ANSWERS.md)

## Troubleshooting

- If npm reports ENOENT for package.json, change to the repository root before running npm commands.
- If the backend exits, check that backend/.env exists and has a JWT_SECRET, ADMIN_EMAIL, and an initial ADMIN_PASSWORD.
- If the frontend cannot reach the API, check NUXT_PUBLIC_API_BASE in frontend/.env and FRONTEND_ORIGIN in backend/.env.
- Use localhost consistently for local Google sign-in. Do not mix localhost and a LAN IP or 127.0.0.1.
- If a previous Nuxt dev session still shows stale UI, stop it with Ctrl+C, run npm run dev again, then hard-refresh the browser.
- If better-sqlite3 cannot install a prebuilt binary, use a supported Node.js release and install the Windows native build tools requested by npm.
