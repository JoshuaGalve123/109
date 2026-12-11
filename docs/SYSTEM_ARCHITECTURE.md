# System Architecture

## At a glance

Laundry Desk is a client-rendered Nuxt 3 frontend and a separate Express REST API. The browser talks to the API over HTTP. Express reads and writes a local SQLite file through better-sqlite3. Google is contacted only for the optional OAuth/OIDC flow; Resend is contacted only when ready-email delivery is configured.

~~~mermaid
flowchart LR
    U[Shop staff or administrator] --> B[Browser]
    B --> N[Nuxt 3 and Vue frontend<br/>localhost:3000]
    N -->|JSON API requests<br/>credentials included| E[Express REST API<br/>localhost:4000]
    E --> R[Routes and middleware]
    R --> C[Controllers]
    C --> S[Services and prepared SQL]
    S --> D[(SQLite file)]
    C -->|OAuth code exchange and ID token verification| G[Google OAuth and OpenID Connect]
    C -->|Optional ready email| M[Resend API]
    E -->|JSON response or redirect| N
    N --> B
~~~

## Process boundaries

### Browser and Nuxt

Nuxt uses client-side rendering (SSR is disabled in nuxt.config.ts). Its pages live under frontend/pages. Shared page behavior is in composables:

- useApi builds requests from NUXT_PUBLIC_API_BASE and sets credentials to include.
- useAuth reads /api/auth/me, performs login/logout, and stores the current user in Nuxt state.
- useToast exposes global success/error messages.

The login page uses the auth layout. Authenticated business pages use the default workspace layout. This separation was added after the workspace loading view could remain visible during signout navigation.

### Express API

backend/src/server.js starts the listener using the configured PORT. backend/src/app.js builds the Express app, registers Helmet, credentialed CORS, JSON parsing, cookie parsing, rate limits, health/auth/business routes, and a generic error handler.

The route modules map method/path pairs to controller functions. Authentication and admin middleware are applied at the route or API group boundary. Controllers validate request data, issue prepared SQL, and call services when a task involves an external provider.

backend/src/config/env.js centralizes backend settings and validates required JWT configuration and the OAuth callback. backend/src/config/database.js resolves the SQLite path, creates its parent folder, opens better-sqlite3, enables WAL mode, and enables foreign keys. backend/src/models/database.js creates missing business tables, runs the Google migration, and seeds only missing initial data.

### SQLite

The database is a local file, not a network service. Foreign keys connect customers, orders, order items, payments, users, notifications, provider identities, and OAuth transactions. The API uses prepared statements and a transaction when creating an order with item rows.

### Google and Resend

Google is the identity provider. The app does not receive a Google password. It receives an authorization code, exchanges it server-side, verifies an ID token, and uses the verified subject to look up an already-linked local user.

Resend is optional. The backend sends email after an order is ready and records the result in notification_logs. The Resend key is backend-only.

## Request flow: normal protected business action

~~~mermaid
sequenceDiagram
    actor Staff
    participant Browser
    participant Page as Nuxt page/composable
    participant API as Express API
    participant Auth as requireAuth
    participant Controller
    participant SQLite

    Staff->>Browser: Submit a form or open a page
    Browser->>Page: Vue event or lifecycle action
    Page->>API: Fetch JSON with credentials included
    API->>Auth: Read laundry_token cookie
    Auth->>SQLite: Verify JWT and load current active user
    Auth-->>Controller: Attach local user and role
    Controller->>Controller: Validate fields and business rules
    Controller->>SQLite: Run prepared SQL / transaction
    SQLite-->>Controller: Rows or write result
    Controller-->>Page: JSON result and HTTP status
    Page-->>Browser: Update reactive state
    Browser-->>Staff: Display updated workspace
~~~

### Example: create an order

1. The order form submits a customer ID and one or more service IDs, quantities, discount, notes, and optional due date.
2. POST /api/orders is protected by requireAuth.
3. orderController checks the customer and each active service, validates quantities and discount, and calculates money values on the server.
4. It inserts an order and its order_items inside a database transaction. Each item stores a snapshot of service name, unit, unit price, quantity, and line total.
5. The controller reads the completed order, related payments, and calculated balance, then returns it to the frontend.
6. The page shows the resulting order number and details.

## Local login and signout

~~~mermaid
sequenceDiagram
    actor User
    participant Login as Nuxt login page
    participant API as Express auth routes
    participant DB as SQLite
    participant Browser

    User->>Login: Enter email and password
    Login->>API: POST /api/auth/login
    API->>DB: Look up normalized email
    DB-->>API: User row with password_hash and role
    API->>API: bcryptjs compare; reject inactive or wrong password
    API-->>Browser: Set HTTP-only laundry_token cookie
    API-->>Login: User ID/name/email/role JSON
    Login-->>User: Navigate to workspace
    User->>Login: Select Sign out
    Login->>API: POST /api/auth/logout with credentials
    API-->>Browser: Clear laundry_token cookie
    Login-->>User: Replace history with /login
~~~

The local JWT is signed with HS256 and expires in 12 hours. The API reloads the active user and role for protected requests; it does not trust a role supplied by the browser. The logout endpoint clears the browser cookie; it does not maintain a server-side denylist for copied JWTs.

## Google OAuth flow

~~~mermaid
sequenceDiagram
    actor User
    participant Browser
    participant Frontend as Nuxt frontend
    participant API as Express API
    participant Store as SQLite OAuth transaction
    participant Google

    User->>Frontend: Select Sign in with Google
    Frontend->>API: GET /api/auth/google
    API->>API: Create state, nonce, browser binding and PKCE verifier
    API->>Store: Save hashed state/binding and short-lived transaction
    API-->>Frontend: Set callback-scoped HTTP-only binding cookie
    API-->>Browser: 302 with Google authorization URL
    Browser->>Google: Follow redirect
    Google-->>User: Select account and approve requested scopes
    Google-->>Browser: Redirect to registered API callback
    Browser->>API: GET callback with authorization code and state
    API->>Store: Validate browser binding and consume transaction once
    API->>Google: Exchange code using PKCE verifier
    Google-->>API: Token response including ID token
    API->>API: Verify signature, issuer, audience, expiry, nonce, verified email
    API->>Store: Resolve provider subject to existing active local user
    API-->>Frontend: Set Laundry Desk session cookie and redirect
~~~

The client registration and local setup details are in [Google Authentication Guide](GOOGLE_AUTHENTICATION_GUIDE.md).

## Express middleware and authorization order

The app applies Helmet security headers, CORS for the configured frontend origin with credentials, JSON parsing with a 1 MB body limit, and cookie parsing. Login, Google operations, link, and unlink have rate limits.

The API health endpoint is public. The auth router is registered before the broad requireAuth middleware, because login and Google callback must be reachable without a Laundry Desk session. Protected auth endpoints explicitly add requireAuth. After the auth router, requireAuth protects the business API tree. requireAdmin adds role restriction to service create/update, staff management, and shop-settings update.

CORS is not authentication. CORS tells browsers which origin may read credentialed API responses. requireAuth and requireAdmin enforce access on the server.

## API route inventory

All business routes below are under /api and require a valid session.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | /api/health | Public | API health response. |
| POST | /api/auth/login | Public, rate limited | Verify local credentials and issue cookie. |
| POST | /api/auth/logout | Public cookie-clearing route | Clear local session cookie. |
| GET | /api/auth/me | Authenticated | Return current local user. |
| GET | /api/auth/csrf | Authenticated | Return a session-derived CSRF token. |
| POST | /api/auth/change-password | Authenticated | Verify current password and replace local password hash. |
| GET | /api/auth/staff | Admin | List staff/user accounts. |
| POST | /api/auth/staff | Admin | Create staff or admin account. |
| GET | /api/auth/google/status | Public, Google route rate limited | Indicate whether Google OAuth is configured. |
| GET | /api/auth/google | Public, rate limited | Start Google login and redirect. |
| GET | /api/auth/google/callback | Public, rate limited | Consume callback and create local session or show result. |
| POST | /api/auth/google/link | Authenticated, CSRF, rate limited | Reauthenticate and begin linking a Google identity. |
| GET | /api/auth/google/connections | Authenticated | Return link status and linked provider email. |
| POST | /api/auth/google/unlink | Authenticated, CSRF, rate limited | Confirm password and disconnect Google identity. |
| GET / POST / GET / PATCH / DELETE | /api/customers and /api/customers/:id | Authenticated | Customer search, create, read, edit, safe deletion. |
| GET / POST / PATCH | /api/services and /api/services/:id | Authenticated; writes are admin-only | List and manage laundry services. |
| GET / POST / GET / PATCH / POST | /api/orders and order subpaths | Authenticated | List/create/read orders, change status, record payment, send ready email. |
| GET | /api/dashboard | Authenticated | Overview totals, recent orders, status counts. |
| GET | /api/dashboard/reports | Authenticated | Date-range sales, collections, and payment-method report. |
| GET / PATCH | /api/dashboard/settings | Authenticated; PATCH admin-only | Read/update shop setting values. |

## Why the layers are separated

A route states which HTTP method and path reach a handler. Middleware checks shared rules such as login, role, origin, and CSRF. A controller understands HTTP input/output and application use cases. A service contains provider or session operations reused by controllers. Models/bootstrap own schema creation and startup data. Config handles environment values and database construction.

This makes it possible to test the Google auth controller with a mock provider while keeping its route and database behavior realistic.
