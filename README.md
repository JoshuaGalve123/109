# Laundry Desk — Single-Shop Laundry Management System

A local-first MVP for one laundry shop. It includes an Express API, SQLite database, and Nuxt 3 web interface.

## Included in this version

- Admin and staff sign-in
- Customer records and customer search
- Configurable laundry services and pricing (per kg, load, or piece)
- Order creation with multiple service lines, optional discount, notes, and due date
- Order status tracking: received → washing → drying → ready → picked up (or cancelled)
- Partial and full payments by cash, GCash, bank transfer, card, or other
- Order payment history and remaining balance
- Printable order receipt (browser print / save as PDF)
- Dashboard and date-range reports
- Shop name setting and staff account creation

## Requirements

- Node.js 20 or newer (Node 24 is suitable)
- npm
- VS Code or another editor

## 1. Configure the backend

Open a terminal in the `backend` folder:

```powershell
Copy-Item .env.example .env
npm install
```

Open `backend/.env` and change at least:

- `JWT_SECRET` to a long, random secret
- `ADMIN_PASSWORD` to a strong password you will remember
- `ADMIN_EMAIL` and `BUSINESS_NAME` to the shop's details

The database file is created automatically at `backend/data/laundry.sqlite` when the API starts. The first run creates the admin account and three sample services. Edit or deactivate the sample services in the app.

Start the API:

```powershell
npm run dev
```

You should see a message that the API is running at `http://localhost:4000`. You can check `http://localhost:4000/api/health` in your browser.

## 2. Configure the frontend

Open a second terminal in the `frontend` folder:

```powershell
Copy-Item .env.example .env
npm install
npm run dev
```

Open the URL shown by Nuxt, normally `http://localhost:3000`.

Sign in using the `ADMIN_EMAIL` and `ADMIN_PASSWORD` values from `backend/.env`.

## 3. Normal daily workflow

1. Add customers under **Customers**.
2. Check and adjust services and prices under **Services & pricing**.
3. Create an order under **Orders → Create order**.
4. Move the order through its status as work progresses.
5. Record deposits or final payments on the order page.
6. Print a receipt when needed.
7. Use **Reports** to review orders and payments by date range.

## Important notes before using it for a real shop

- This is an MVP starter, not yet a production-hardened point-of-sale system.
- It uses a local SQLite database. Back up `backend/data/laundry.sqlite` regularly.
- Do not expose the API directly to the public internet without HTTPS, a production deployment configuration, and a security review.
- Change the temporary/default admin password before entering real customer data.
- Payment records are manual records only. This app does not connect to GCash, banks, or payment gateways.
- Reports distinguish order sales value from payments collected. These numbers can differ when customers pay deposits or settle balances later.
- The dashboard's daily date boundary follows the computer/server local timezone. For deployment, set the server timezone deliberately (Asia/Manila is appropriate for a shop in the Philippines).
- Customer data is personal information. Restrict account access and create routine encrypted backups.

## Project structure

```text
laundry-management/
├── backend/
│   ├── src/
│   │   ├── middleware/     # Authentication and role checks
│   │   ├── routes/         # API endpoints
│   │   ├── db.js           # SQLite schema and initial data
│   │   ├── server.js       # Express app entry point
│   │   └── utils.js        # Order number, money, and payment helpers
│   ├── data/               # Created automatically; contains the SQLite database
│   └── .env.example
└── frontend/
    ├── assets/css/         # Application styling
    ├── composables/        # API and authentication helpers
    ├── layouts/            # Main application shell
    ├── pages/              # Dashboard, orders, customers, services, reports, settings
    └── nuxt.config.ts
```

## Next development milestones

1. Add edit/archive controls for customers and safer staff account deactivation.
2. Add password change and password reset workflow.
3. Add SMS/notification integration only if the shop needs it.
4. Add daily database backup and restore tools.
5. Deploy behind HTTPS only after testing permissions, validation, and backups.
