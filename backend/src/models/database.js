const bcrypt = require('bcryptjs');
const config = require('../config/env');
const db = require('../config/database');
const migrateGoogleAuth = require('./migrations/001_google_auth');

db.exec([
  'CREATE TABLE IF NOT EXISTS users (',
  '  id INTEGER PRIMARY KEY AUTOINCREMENT,',
  '  name TEXT NOT NULL,',
  '  email TEXT NOT NULL UNIQUE,',
  '  password_hash TEXT NOT NULL,',
  "  role TEXT NOT NULL DEFAULT 'staff' CHECK(role IN ('admin', 'staff')),",
  '  active INTEGER NOT NULL DEFAULT 1,',
  "  created_at TEXT NOT NULL DEFAULT (datetime('now'))",
  ');',
  'CREATE TABLE IF NOT EXISTS customers (',
  '  id INTEGER PRIMARY KEY AUTOINCREMENT,',
  '  name TEXT NOT NULL,',
  '  phone TEXT,',
  '  email TEXT,',
  '  notes TEXT,',
  "  created_at TEXT NOT NULL DEFAULT (datetime('now'))",
  ');',
  'CREATE INDEX IF NOT EXISTS idx_customers_name ON customers(name);',
  'CREATE TABLE IF NOT EXISTS services (',
  '  id INTEGER PRIMARY KEY AUTOINCREMENT,',
  '  name TEXT NOT NULL,',
  '  description TEXT,',
  '  price REAL NOT NULL CHECK(price >= 0),',
  "  unit TEXT NOT NULL CHECK(unit IN ('kg', 'load', 'piece')),",
  '  active INTEGER NOT NULL DEFAULT 1,',
  "  created_at TEXT NOT NULL DEFAULT (datetime('now'))",
  ');',
  'CREATE TABLE IF NOT EXISTS orders (',
  '  id INTEGER PRIMARY KEY AUTOINCREMENT,',
  '  order_number TEXT NOT NULL UNIQUE,',
  '  customer_id INTEGER NOT NULL REFERENCES customers(id),',
  "  status TEXT NOT NULL DEFAULT 'received' CHECK(status IN ('received','washing','ready','picked_up','cancelled')),",
  "  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK(payment_status IN ('unpaid','partial','paid')),",
  '  subtotal REAL NOT NULL DEFAULT 0,',
  '  discount REAL NOT NULL DEFAULT 0,',
  '  total REAL NOT NULL DEFAULT 0,',
  '  notes TEXT,',
  '  due_at TEXT,',
  '  created_by INTEGER REFERENCES users(id),',
  "  created_at TEXT NOT NULL DEFAULT (datetime('now')),",
  "  updated_at TEXT NOT NULL DEFAULT (datetime('now'))",
  ');',
  'CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);',
  'CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);',
  'CREATE TABLE IF NOT EXISTS order_items (',
  '  id INTEGER PRIMARY KEY AUTOINCREMENT,',
  '  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,',
  '  service_id INTEGER NOT NULL REFERENCES services(id),',
  '  service_name TEXT NOT NULL,',
  '  unit TEXT NOT NULL,',
  '  quantity REAL NOT NULL CHECK(quantity > 0),',
  '  unit_price REAL NOT NULL CHECK(unit_price >= 0),',
  '  line_total REAL NOT NULL CHECK(line_total >= 0)',
  ');',
  'CREATE TABLE IF NOT EXISTS payments (',
  '  id INTEGER PRIMARY KEY AUTOINCREMENT,',
  '  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,',
  '  amount REAL NOT NULL CHECK(amount > 0),',
  "  method TEXT NOT NULL CHECK(method IN ('cash','gcash','bank_transfer','card','other')),",
  '  reference TEXT,',
  '  received_by INTEGER REFERENCES users(id),',
  "  created_at TEXT NOT NULL DEFAULT (datetime('now'))",
  ');',
  'CREATE TABLE IF NOT EXISTS settings (',
  '  key TEXT PRIMARY KEY,',
  '  value TEXT NOT NULL',
  ');',
  'CREATE TABLE IF NOT EXISTS notification_logs (',
  '  id INTEGER PRIMARY KEY AUTOINCREMENT,',
  '  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,',
  "  provider TEXT NOT NULL DEFAULT 'resend',",
  '  recipient TEXT NOT NULL,',
  "  status TEXT NOT NULL CHECK(status IN ('sent','failed')),",
  '  provider_message_id TEXT,',
  '  error_message TEXT,',
  '  created_by INTEGER REFERENCES users(id),',
  "  created_at TEXT NOT NULL DEFAULT (datetime('now'))",
  ');',
  'CREATE INDEX IF NOT EXISTS idx_notification_logs_order ON notification_logs(order_id);'
].join('\n'));

migrateGoogleAuth(db);

const existingAdmin = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
if (!existingAdmin) {
  if (!config.adminEmail || config.adminPassword.length < 8) {
    throw new Error('Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 8 characters in backend/.env before the first run.');
  }
  const hash = bcrypt.hashSync(config.adminPassword, 12);
  db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
    .run(config.adminName || 'Shop Administrator', config.adminEmail, hash, 'admin');
  console.log('Initial administrator created for ' + config.adminEmail);
}

const settingInsert = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
settingInsert.run('business_name', config.businessName);

const serviceCount = db.prepare('SELECT COUNT(*) AS count FROM services').get().count;
if (serviceCount === 0) {
  const insert = db.prepare('INSERT INTO services (name, description, price, unit) VALUES (?, ?, ?, ?)');
  const seed = db.transaction(() => {
    insert.run('Wash & Dry', 'Standard wash and dry service', 45, 'kg');
    insert.run('Wash, Dry & Fold', 'Wash, dry, and fold clothes', 60, 'kg');
    insert.run('Comforter', 'Wash one comforter', 150, 'piece');
  });
  seed();
}

module.exports = db;
