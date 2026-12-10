# Laundry Desk — IT 109 Project

A simple single-shop laundry management system built with **Nuxt 3**, **Express**, and **SQLite**.

## Included features

- Admin and staff sign-in with protected API routes
- Customer records: create, search, edit, and delete customers without order history
- Laundry services and pricing: create, edit, and deactivate services
- Order creation with multiple services, quantity, discount, notes, and due date
- Order status tracking: received → washing → drying → ready → picked up (or cancelled)
- Manual partial and full payment records (cash, GCash, bank transfer, card, or other)
- Payment history and remaining balance
- Printable receipt
- Basic dashboard and date-range reports
- Basic shop settings and staff account creation
- Third-party email integration using Resend when an order is ready for pickup

## Deliberately out of scope

This student project does not include password reset, SMS, payment gateway connections, advanced staff permission settings, inventory management, advanced analytics, or a backup/restore management interface. These are not needed for the current project scope.

## Requirements

- Node.js 20 or newer
- npm
- VS Code or another editor

## 1. Configure the backend

Open a terminal in `backend`:

```powershell
Copy-Item .env.example .env
npm install
```

Edit `backend/.env`:

- Set `JWT_SECRET` to a long random secret.
- Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` for the initial administrator.
- Set `BUSINESS_NAME`.
- For the third-party email integration, set `RESEND_API_KEY` and `EMAIL_FROM`.

The SQLite database is created automatically at `backend/data/laundry.sqlite` when the API starts. The first run creates an administrator and three sample services.

Start the backend:

```powershell
npm run dev
```

The API runs at `http://localhost:4000`. Check `http://localhost:4000/api/health`.

## 2. Configure the frontend

Open a second terminal in `frontend`:

```powershell
Copy-Item .env.example .env
npm install
npm run dev
```

Open the URL printed by Nuxt, normally `http://localhost:3000`.

Sign in using the administrator email and password configured in `backend/.env`.

## 3. Resend email integration setup

1. Create a Resend account and generate an API key.
2. Add the API key to `RESEND_API_KEY` in `backend/.env`.
3. Set `EMAIL_FROM` to a sender address allowed by your Resend account. For production sending, verify your domain with Resend.
4. Add an email address to a customer record.
5. Create an order for that customer and change its status to **Ready**.
6. Open the order details and click **Send ready email**.

The Express backend sends the request to Resend. The API key is never sent to the browser. Each attempt is recorded in SQLite. If Resend rejects the request, the app shows the error so it can be corrected.

This integration sends an email only. It does not implement SMS or delivery-status webhooks.

## 4. Normal workflow

1. Add a customer.
2. Configure laundry services and prices.
3. Create an order.
4. Update the order status as work progresses.
5. Record payments or deposits.
6. Print a receipt.
7. When the order is ready, optionally send the customer an email.
8. Review the dashboard and date-range reports.

## Security notes

- Passwords are hashed using bcrypt.
- JWT sessions are stored in an HTTP-only cookie.
- Protected API routes require authentication.
- Service and shop configuration changes are restricted to administrators.
- Keep `.env` files private; never commit API keys or JWT secrets.
- Use HTTPS and review cookie settings before public deployment.
- Customer records with order history cannot be deleted, preserving transaction records.

## Project structure

```text
laundry-management/
├── backend/
│   ├── src/
│   │   ├── middleware/auth.js
│   │   ├── routes/             # auth, customers, services, orders, dashboard
│   │   ├── db.js               # SQLite tables and initial data
│   │   ├── server.js           # Express API
│   │   └── utils.js            # Money and order helpers
│   └── .env.example
└── frontend/
    ├── assets/css/
    ├── composables/            # API and authentication helpers
    ├── layouts/
    ├── pages/                  # Dashboard and business modules
    └── nuxt.config.ts
```
