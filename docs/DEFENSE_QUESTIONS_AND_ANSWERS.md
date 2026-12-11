# Defense Questions and Answers

These answers describe the current code. Keep them short during a presentation, then offer a deeper explanation if asked.

## Project and architecture

### 1. What problem does Laundry Desk solve?
It keeps a laundry shop's customer, service, order, status, payment, receipt, and reporting information in one application instead of scattered paper or spreadsheets.

### 2. Who uses the system?
Shop staff use customer, service, and order functions. Administrators can also manage staff accounts, services, and shop settings.

### 3. Why did you choose Nuxt and Vue?
Vue provides reactive UI components. Nuxt adds file-based routing, layouts, runtime configuration, and production build tools that organize the frontend.

### 4. Why is TypeScript used?
Frontend TypeScript catches many data-shape and interface mistakes during development. The backend currently uses JavaScript.

### 5. What does Node.js do?
Node.js runs the Express API and the Nuxt development/build tools.

### 6. What does Express do?
Express routes HTTP requests, applies middleware, calls controllers, and returns JSON or redirects.

### 7. Why SQLite?
This is a single-shop application with a local deployment target. SQLite stores relational data in a file and does not require a separate database server. A larger multi-site deployment might need a server database.

### 8. Why is XAMPP not required?
The project has no PHP, Apache, MySQL, or MariaDB dependency. Node runs both app processes, and SQLite is embedded.

### 9. Why use npm workspaces?
They let the repository root install and run backend and frontend packages together while each workspace retains its own package manifest.

### 10. What does concurrently do?
It starts the API and frontend from the root npm script, labels the output, and coordinates process shutdown across Windows and other operating systems.

### 11. What is a REST API?
It exposes resources and actions through HTTP methods and paths, such as GET /api/orders and POST /api/orders, with JSON request and response bodies.

### 12. Why split routes and controllers?
Routes declare which method/path reaches a handler. Controllers validate request values and perform the application operation. This makes the HTTP map easier to scan and the logic easier to test.

### 13. What does the services folder do?
It isolates operations such as OAuth code exchange, session token handling, and ready-email delivery from route declarations.

### 14. What does a database migration do?
It changes or extends schema in a controlled repeatable way. The Google migration creates two new tables transactionally without replacing existing business tables.

## Data and business rules

### 15. What are the main database tables?
customers, users, services, orders, order_items, payments, settings, notification_logs, user_auth_providers, and oauth_transactions.

### 16. How are customers and orders related?
orders.customer_id is a foreign key to customers.id. One customer may have many orders; each order must have a customer.

### 17. Why does order_items save a service name and price?
They are snapshots. If the current service name or price later changes, an old receipt still reflects what was ordered at that time.

### 18. What does a foreign key provide?
It connects related rows and lets SQLite reject references to missing parent rows. The app enables foreign-key enforcement on its database connection.

### 19. Which order statuses are supported?
received, washing, ready, picked_up, and cancelled. The API and database constraint do not include drying.

### 20. Does the app accept partial payments?
The table has a partial payment_status value, but the current endpoint requires each recorded amount to equal the full remaining balance. The normal UI/API therefore does not record deposits or partial payments.

### 21. Is payment processed by a gateway?
No. The application records manual cash or GCash payment information. It does not send card data to a processor or settle a transaction.

### 22. What happens when someone deletes a customer?
The API refuses deletion if an order references that customer, preserving transaction history.

### 23. Does the app send SMS?
No. It can optionally request a ready email through Resend. There is no SMS or delivery-status webhook.

## Authentication and security

### 24. What is authentication?
Authentication establishes which user has signed in. Here it uses a local email/password or a previously linked Google identity.

### 25. What is authorization?
Authorization decides what the signed-in user can do. requireAdmin protects selected management operations from staff users.

### 26. How is a password stored?
The application stores a bcryptjs hash, not plaintext. During login bcryptjs compares the submitted password with the stored hash. New hashes use cost 12.

### 27. What is a JWT?
A JSON Web Token is a signed set of claims. The app signs the local user ID with HS256 and a private JWT secret. It is signed, not encrypted, so the token must not contain secrets.

### 28. Where is the JWT stored?
In an HTTP-only cookie named laundry_token. JavaScript cannot read that cookie. It uses SameSite Lax and is Secure in production or when configured secure.

### 29. What does requireAuth check?
It verifies the JWT signature/expiry, loads the local user by ID, checks that the account is active, and attaches the current role to the request.

### 30. Does logout revoke a copied JWT?
The logout endpoint clears the browser cookie; there is no server-side JWT denylist. A copied token could remain cryptographically valid until expiry, so it must be protected like a credential. The configured lifetime is 12 hours.

### 31. Why does changing ADMIN_PASSWORD not change an existing account?
That value is used only when seeding an administrator if none exists. Existing accounts use their database password_hash. Changing a password requires updating the hash through the password-change flow or an explicitly authorized account update.

### 32. What happened with the admin password mismatch?
The environment bootstrap values and existing database hash differed. The existing account was updated only after explicit user approval. Its row identity, role, active state, and business data were preserved. The password itself is not included in documentation.

### 33. What is CSRF protection?
It helps prevent a different website from causing a browser to submit an unwanted authenticated request. Google account link/unlink requests require the exact configured Origin and an HMAC token tied to the current session.

### 34. Is CSRF middleware applied to every write endpoint?
No. In the current code, requireCsrf is explicitly attached to Google link and unlink. Other cookie-authenticated write endpoints do not use this middleware. SameSite cookies and CORS are not full substitutes for a complete CSRF policy, so this is a documented hardening item before a broader public deployment.

### 35. What does CORS do?
CORS tells browsers which frontend origin may read responses from the API and whether credentials are allowed. It is not a login or authorization check.

## Google authentication

### 36. What is the difference between OAuth and OpenID Connect?
OAuth 2.0 delegates authorization and defines the code flow. OpenID Connect adds identity information and an ID token. This app uses OAuth code flow with OIDC identity scopes.

### 37. Why use account linking instead of automatic registration?
It ensures Google identity maps only to a local account that a user or administrator already authorized. A Google email cannot create a new staff or admin account or choose its role.

### 38. Why use the Google subject instead of email as the key?
The subject is the stable provider identifier for that Google identity. Email can change and should not silently merge local accounts.

### 39. What does state protect?
It ties a callback to the authorization request and helps prevent login CSRF. The database stores a hash of state and consumes the transaction once.

### 40. What does PKCE protect?
It binds the authorization code exchange to a verifier created before redirect. A party that only steals the code cannot exchange it without the verifier.

### 41. What does nonce protect?
It binds the returned OIDC ID token to this login transaction and helps prevent replay of a token from another request.

### 42. What is browser binding?
The API sets a short-lived HTTP-only cookie for the callback path and stores only its hash. A matching state value without the same browser cookie cannot complete the transaction.

### 43. Does Google login create a local user?
No. The callback searches user_auth_providers by Google subject. If no mapping exists, the app returns not_linked.

### 44. Can the Google email differ from the local email?
Yes. The verified subject links the identities. The Google email is stored as provider metadata; the local email and local account remain authoritative.

### 45. What does unlink do?
It requires the local session, CSRF token, confirmation, and current password, then deletes the Google mapping. It does not delete the local account or its business data.

### 46. Was live Google login tested?
No. The automated suite uses a mocked provider and temporary SQLite databases. A real account-selection and consent test must be done manually with an approved test user.

### 47. What is Google Authenticator?
Google Authenticator is an app for time-based one-time codes used in some multi-factor login systems. It is different from Google OAuth sign-in and different from the Node Google Auth Library.

### 48. Why must localhost be used consistently?
The OAuth origin, callback, CORS origin, and browser cookie host are configured for localhost. A LAN IP or 127.0.0.1 is a different browser origin/host and may fail authorization or lose the callback binding cookie.

## Development and validation

### 49. Why did npm return ENOENT originally?
The repository root and 109 wrapper lacked package.json; the manifests were deeper in backend and frontend. Running npm from a directory without a package manifest produced ENOENT. The workspace root now has a package.json.

### 50. Why was the 109 folder removed?
It was only an extra wrapper around the two applications. Moving backend and frontend to the repository root reduced navigation and enabled root npm commands. The exact historical reason for the name 109 is not recorded.

### 51. How was Git history preserved?
The .git directory and commit history were retained. Git recognizes many 109/ to root file moves by content similarity. No repository replacement was needed.

### 52. What were the suspicious initializer files?
The old backend/init and frontend/init included large obfuscated appended JavaScript and subprocess/network indicators. They were removed without execution. Their intended full behavior was not verified.

### 53. What caused the Nuxt #app-manifest error?
Vite could not resolve the Nuxt virtual alias in the development build. The app is client-only and does not use that manifest, so experimental.appManifest was disabled. Typecheck and build passed afterward.

### 54. Which validations passed?
The recorded backend suite passed all four top-level tests, Nuxt typecheck and production build passed, the local health and login requests succeeded, the CORS preflight succeeded, and SQLite integrity/foreign-key checks passed.

### 55. Was npm audit clean forever?
No audit result is permanent. npm install reported zero vulnerabilities at the time it ran. Run npm audit again before release because package advisories change.

### 56. Is there a lint command?
No. No lint script is configured in the root or workspace package manifests.

### 57. What is the biggest current deployment limitation?
It is designed as a local single-shop system with SQLite. A larger multi-server deployment would need an operational plan for database concurrency/backups, shared rate-limit storage, secrets, monitoring, HTTPS, and likely a server database.

### 58. What security limitation should be addressed next?
The current CSRF middleware is applied to Google link and unlink but not all cookie-authenticated mutation routes. Before a broader public deployment, define and apply a consistent CSRF/origin policy to every state-changing endpoint.
