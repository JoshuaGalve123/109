# Database Documentation

## SQLite in this application

SQLite is an embedded relational database. better-sqlite3 opens a file directly from the Node process; there is no separate database server or database account. The default file is backend/data/laundry.sqlite. DATABASE_PATH may instead be absolute or relative to the backend directory.

The backend connection in backend/src/config/database.js creates the parent directory, enables write-ahead logging (WAL), and turns on SQLite foreign-key enforcement. WAL improves concurrent reader behavior while the backend is operating. When copying a live database, stop the backend first and preserve any matching -wal and -shm sidecar files.

The database file and sidecars are excluded from Git. No personal rows or credential values are included in this document.

## Initialization and data preservation

During startup, backend/src/models/database.js runs CREATE TABLE IF NOT EXISTS statements for the business schema, then invokes backend/src/models/migrations/001_google_auth.js. This migration runs inside a SQLite transaction and creates the two Google-auth tables and indexes only when absent. It does not drop, replace, or rewrite the users, customer, order, payment, service, or settings tables. It also removes expired OAuth transaction rows.

Initialization seeds an administrator only when there is no row whose role is admin. ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD supply that first account; the password is stored as a bcryptjs hash at cost 12. The business name uses INSERT OR IGNORE. Three starter services are added only when the services table is empty. Existing data is not reseeded or reset.

There is no separate migration CLI or migration-history table in this implementation. The Google migration is designed to be safe to run on each startup.

## Entity relationship diagram

~~~mermaid
erDiagram
    CUSTOMERS ||--o{ ORDERS : places
    USERS o|--o{ ORDERS : creates
    ORDERS ||--o{ ORDER_ITEMS : contains
    SERVICES ||--o{ ORDER_ITEMS : referenced_by
    ORDERS ||--o{ PAYMENTS : has
    USERS o|--o{ PAYMENTS : receives
    ORDERS ||--o{ NOTIFICATION_LOGS : has
    USERS o|--o{ NOTIFICATION_LOGS : creates
    USERS ||--o| USER_AUTH_PROVIDERS : links
    USERS o|--o{ OAUTH_TRANSACTIONS : owns_link_flow

    CUSTOMERS {
        INTEGER id PK
        TEXT name
        TEXT phone
        TEXT email
        TEXT notes
        TEXT created_at
    }
    USERS {
        INTEGER id PK
        TEXT name
        TEXT email UK
        TEXT password_hash
        TEXT role
        INTEGER active
        TEXT created_at
    }
    SERVICES {
        INTEGER id PK
        TEXT name
        TEXT description
        REAL price
        TEXT unit
        INTEGER active
        TEXT created_at
    }
    ORDERS {
        INTEGER id PK
        TEXT order_number UK
        INTEGER customer_id FK
        TEXT status
        TEXT payment_status
        REAL subtotal
        REAL discount
        REAL total
        TEXT notes
        TEXT due_at
        INTEGER created_by FK
        TEXT created_at
        TEXT updated_at
    }
    ORDER_ITEMS {
        INTEGER id PK
        INTEGER order_id FK
        INTEGER service_id FK
        TEXT service_name
        TEXT unit
        REAL quantity
        REAL unit_price
        REAL line_total
    }
    PAYMENTS {
        INTEGER id PK
        INTEGER order_id FK
        REAL amount
        TEXT method
        TEXT reference
        INTEGER received_by FK
        TEXT created_at
    }
    SETTINGS {
        TEXT key PK
        TEXT value
    }
    NOTIFICATION_LOGS {
        INTEGER id PK
        INTEGER order_id FK
        TEXT provider
        TEXT recipient
        TEXT status
        TEXT provider_message_id
        TEXT error_message
        INTEGER created_by FK
        TEXT created_at
    }
    USER_AUTH_PROVIDERS {
        INTEGER id PK
        INTEGER user_id FK
        TEXT provider
        TEXT provider_subject
        TEXT provider_email
        TEXT created_at
        TEXT updated_at
    }
    OAUTH_TRANSACTIONS {
        TEXT state_hash PK
        TEXT browser_hash
        TEXT nonce
        TEXT code_verifier
        TEXT purpose
        INTEGER user_id FK
        TEXT session_hash
        INTEGER created_at
        INTEGER expires_at
    }
~~~

The optional users-to-orders/payments/notification rows refer to nullable actor columns. oauth_transactions.user_id is null for a login transaction and populated for a link transaction. Each user can have at most one mapping per provider; the current provider check permits only Google.

## Tables and columns

SQLite uses type affinity. INTEGER, REAL, and TEXT below are the declared affinities, not rigid server types. A primary key identifies one row. AUTOINCREMENT asks SQLite not to reuse a deleted integer ID. UNIQUE and CHECK constraints are enforced by SQLite.

### customers

Purpose: contact information for a person placing laundry orders.

| Column | Type | Rules | Meaning |
| --- | --- | --- | --- |
| id | INTEGER | Primary key, autoincrement | Internal customer ID. |
| name | TEXT | Required | Customer display name. |
| phone | TEXT | Nullable | Contact phone. |
| email | TEXT | Nullable | Contact email; used by optional ready email. |
| notes | TEXT | Nullable | Staff notes. |
| created_at | TEXT | Required, defaults to datetime('now') | Creation time. |

There is an index on name. One customer can have multiple orders. The API refuses deletion when order history exists.

### users

Purpose: local identities and roles for administrators and staff.

| Column | Type | Rules | Meaning |
| --- | --- | --- | --- |
| id | INTEGER | Primary key, autoincrement | Stable local user ID. |
| name | TEXT | Required | User display name. |
| email | TEXT | Required, unique | Local login email. |
| password_hash | TEXT | Required | bcryptjs hash; never the plaintext password. |
| role | TEXT | Required, default staff, CHECK admin/staff | Authorization role. |
| active | INTEGER | Required, default 1 | 1 means active; 0 means inactive. |
| created_at | TEXT | Required, defaults to datetime('now') | Creation time. |

Google login does not replace this record. Middleware reloads the role and active flag from this table.

### services

Purpose: named laundry services and their unit prices.

| Column | Type | Rules | Meaning |
| --- | --- | --- | --- |
| id | INTEGER | Primary key, autoincrement | Internal service ID. |
| name | TEXT | Required | Service label. |
| description | TEXT | Nullable | Service details. |
| price | REAL | Required, CHECK price >= 0 | Price for one unit. |
| unit | TEXT | Required, CHECK kg/load/piece | Pricing unit. |
| active | INTEGER | Required, default 1 | Inactive services are not selectable for new orders. |
| created_at | TEXT | Required, defaults to datetime('now') | Creation time. |

The API exposes listing to signed-in users. Service creation and edits require administrator role.

### orders

Purpose: order header, customer relationship, lifecycle status, and totals.

| Column | Type | Rules | Meaning |
| --- | --- | --- | --- |
| id | INTEGER | Primary key, autoincrement | Internal order ID. |
| order_number | TEXT | Required, unique | Human-readable order reference. |
| customer_id | INTEGER | Required, foreign key to customers.id | Customer who owns the order. |
| status | TEXT | Required, default received; CHECK received/washing/ready/picked_up/cancelled | Laundry lifecycle state. |
| payment_status | TEXT | Required, default unpaid; CHECK unpaid/partial/paid | Aggregate payment state. |
| subtotal | REAL | Required, default 0 | Sum of line totals before discount. |
| discount | REAL | Required, default 0 | Discount amount. |
| total | REAL | Required, default 0 | Subtotal less discount. |
| notes | TEXT | Nullable | Order notes. |
| due_at | TEXT | Nullable | Optional requested due date/time string. |
| created_by | INTEGER | Nullable foreign key to users.id | Staff member who created the order. |
| created_at | TEXT | Required, defaults to datetime('now') | Creation time. |
| updated_at | TEXT | Required, defaults to datetime('now') | Most recent controller update. |

Indexes support status and creation-time lookups. Order number also has a unique constraint. The API allows only the listed status values; drying is not one of them.

### order_items

Purpose: the service lines that make up an order.

| Column | Type | Rules | Meaning |
| --- | --- | --- | --- |
| id | INTEGER | Primary key, autoincrement | Internal line ID. |
| order_id | INTEGER | Required, foreign key to orders.id, ON DELETE CASCADE | Parent order. |
| service_id | INTEGER | Required, foreign key to services.id | Original service reference. |
| service_name | TEXT | Required | Service name snapshot at order time. |
| unit | TEXT | Required | Unit snapshot at order time. |
| quantity | REAL | Required, CHECK quantity > 0 | Ordered quantity. |
| unit_price | REAL | Required, CHECK unit_price >= 0 | Price snapshot. |
| line_total | REAL | Required, CHECK line_total >= 0 | Calculated quantity times unit price. |

The name, unit, and price snapshots preserve what the customer bought even if the service description or current price changes later. Deleting an order cascades to its lines.

### payments

Purpose: manually recorded money received for an order.

| Column | Type | Rules | Meaning |
| --- | --- | --- | --- |
| id | INTEGER | Primary key, autoincrement | Internal payment ID. |
| order_id | INTEGER | Required, foreign key to orders.id, ON DELETE CASCADE | Paid order. |
| amount | REAL | Required, CHECK amount > 0 | Amount recorded. |
| method | TEXT | Required, CHECK cash/gcash/bank_transfer/card/other | Schema-level method constraint. |
| reference | TEXT | Nullable | Optional transaction reference. |
| received_by | INTEGER | Nullable foreign key to users.id | Staff member recording payment. |
| created_at | TEXT | Required, defaults to datetime('now') | Payment time. |

The current order endpoint accepts cash or GCash and requires an amount equal to the full remaining balance. The schema has a partial status value and broader method constraint for data compatibility, but that does not mean the UI/API currently supports partial payments or card processing.

### settings

Purpose: small key/value application settings, such as the shop display name.

| Column | Type | Rules | Meaning |
| --- | --- | --- | --- |
| key | TEXT | Primary key | Setting name. |
| value | TEXT | Required | Setting value. |

The current update controller allows changing business_name. The table is not a general secrets store.

### notification_logs

Purpose: record the outcome of an optional ready-for-pickup email attempt.

| Column | Type | Rules | Meaning |
| --- | --- | --- | --- |
| id | INTEGER | Primary key, autoincrement | Internal log ID. |
| order_id | INTEGER | Required, foreign key to orders.id, ON DELETE CASCADE | Related order. |
| provider | TEXT | Required, default resend | Email provider label. |
| recipient | TEXT | Required | Destination used for the attempt. |
| status | TEXT | Required, CHECK sent/failed | Result of the provider call. |
| provider_message_id | TEXT | Nullable | Provider identifier after success. |
| error_message | TEXT | Nullable | Bounded error text after failure. |
| created_by | INTEGER | Nullable foreign key to users.id | Staff member who initiated it. |
| created_at | TEXT | Required, defaults to datetime('now') | Attempt time. |

An index supports order-based lookup. This table stores the attempt, not a delivery webhook or proof that a person opened the message.

### user_auth_providers

Purpose: link a verified external identity to one existing local user.

| Column | Type | Rules | Meaning |
| --- | --- | --- | --- |
| id | INTEGER | Primary key, autoincrement | Mapping row ID. |
| user_id | INTEGER | Required, foreign key to users.id, ON DELETE CASCADE | Local account. |
| provider | TEXT | Required, CHECK google | Provider name. |
| provider_subject | TEXT | Required | Stable provider subject identifier. |
| provider_email | TEXT | Required | Verified provider email captured at link time. |
| created_at | TEXT | Required, defaults to datetime('now') | Link creation time. |
| updated_at | TEXT | Required, defaults to datetime('now') | Mapping update time. |

UNIQUE(provider, provider_subject) prevents the same Google identity from being linked to two local accounts. UNIQUE(user_id, provider) prevents one user from linking two Google identities at the same time. Deleting the local user cascades to the mapping.

An index on user_id supports looking up a user's connected provider. The unique constraints also create SQLite uniqueness indexes.

### oauth_transactions

Purpose: temporary state for an OAuth login or account-link flow.

| Column | Type | Rules | Meaning |
| --- | --- | --- | --- |
| state_hash | TEXT | Primary key | SHA-256 hash of the public OAuth state. |
| browser_hash | TEXT | Required | SHA-256 hash of browser-binding cookie value. |
| nonce | TEXT | Required | Expected OIDC nonce. |
| code_verifier | TEXT | Required | PKCE verifier used during code exchange. |
| purpose | TEXT | Required, CHECK login/link | Intended flow. |
| user_id | INTEGER | Nullable foreign key to users.id, ON DELETE CASCADE | Set for link flow; null for login. |
| session_hash | TEXT | Nullable | Hash of the local session for link flow. |
| created_at | INTEGER | Required | Unix epoch milliseconds from Date.now(). |
| expires_at | INTEGER | Required | Expiry time in epoch milliseconds. |

A table CHECK constraint requires login rows to have null user_id/session_hash and link rows to have both. An index on expires_at supports cleanup. A callback consumes a row once; expired rows are pruned during startup and transaction creation. The table is short-lived flow state, not a durable session store.

## Relationships

- One customer can have many orders. Each order must point to a customer.
- One user may create many orders, receive many payments, and create many notification rows. The actor foreign keys are nullable.
- One order can have many order_items, payments, and notification attempts.
- Each order item references the service record and also saves a snapshot of service name, unit, and price.
- One user has zero or one Google mapping in the current schema.
- OAuth login transactions have no user ID. Link transactions refer to a user and the session hash that began the flow.
- settings is a standalone key/value table.

## Inspecting the database in VS Code

1. Install a SQLite Viewer extension from the VS Code Extensions view.
2. Use the extension’s Open Database command or SQLite Explorer to open backend/data/laundry.sqlite.
3. Expand the schema to inspect table definitions and foreign keys.
4. To review structure without customer records, inspect sqlite_master or the table-info view rather than opening row contents.
5. Do not edit or delete live rows during a project demonstration. Make a backup first, and stop the backend before copying a live database.

Read-only schema checks can also be run with a SQLite client:

~~~sql
SELECT name, sql
FROM sqlite_master
WHERE type = 'table'
  AND name NOT LIKE 'sqlite_%'
ORDER BY name;

PRAGMA table_info(orders);
PRAGMA foreign_key_list(orders);
PRAGMA foreign_key_check;
~~~

A healthy integrity check returns ok. These commands inspect schema/integrity and do not disclose actual records.
