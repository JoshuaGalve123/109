const { requireAdmin } = require('../middleware/auth');
const router = require('express').Router();
const db = require('../db');
const { money } = require('../utils');

router.get('/', (_req, res) => {
  const today = db.prepare(`
    SELECT COUNT(*) AS order_count,
      COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total ELSE 0 END), 0) AS order_value,
      COALESCE(SUM(CASE WHEN status = 'ready' THEN 1 ELSE 0 END), 0) AS ready_count,
      COALESCE(SUM(CASE WHEN status NOT IN ('picked_up','cancelled') THEN 1 ELSE 0 END), 0) AS active_count
    FROM orders WHERE date(created_at) = date('now','localtime')
  `).get();
  const paidToday = db.prepare(`SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE date(created_at) = date('now','localtime')`).get().total;
  const recentOrders = db.prepare(`
    SELECT o.id, o.order_number, o.status, o.payment_status, o.total, o.created_at,
      c.name AS customer_name
    FROM orders o JOIN customers c ON c.id = o.customer_id ORDER BY o.id DESC LIMIT 8
  `).all();
  const statusCounts = db.prepare(`SELECT status, COUNT(*) AS count FROM orders WHERE status NOT IN ('picked_up','cancelled') GROUP BY status`).all();
  res.json({
    today: { ...today, order_value: money(today.order_value), paid: money(paidToday) },
    recent_orders: recentOrders,
    status_counts: statusCounts
  });
});

router.get('/reports', (req, res) => {
  const from = String(req.query.from || new Date().toISOString().slice(0, 10));
  const to = String(req.query.to || new Date().toISOString().slice(0, 10));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) {
    return res.status(400).json({ error: 'Enter a valid date range.' });
  }
  const orderSummary = db.prepare(`SELECT COUNT(*) AS order_count, COALESCE(SUM(total),0) AS sales, COALESCE(SUM(discount),0) AS discounts
    FROM orders WHERE date(created_at, 'localtime') BETWEEN ? AND ? AND status != 'cancelled'`).get(from, to);
  const payments = db.prepare(`SELECT COALESCE(SUM(amount),0) AS collected FROM payments WHERE date(created_at, 'localtime') BETWEEN ? AND ?`).get(from, to);
  const daily = db.prepare(`SELECT date(created_at) AS day, COUNT(*) AS orders, COALESCE(SUM(total),0) AS sales
    FROM orders WHERE date(created_at, 'localtime') BETWEEN ? AND ? AND status != 'cancelled' GROUP BY date(created_at) ORDER BY day`).all(from, to);
  const methods = db.prepare(`SELECT method, COALESCE(SUM(amount),0) AS amount, COUNT(*) AS transactions
    FROM payments WHERE date(created_at, 'localtime') BETWEEN ? AND ? GROUP BY method ORDER BY amount DESC`).all(from, to);
  res.json({ from, to, summary: { ...orderSummary, sales: money(orderSummary.sales), discounts: money(orderSummary.discounts), collected: money(payments.collected) }, daily, payment_methods: methods });
});

router.get('/settings', (_req, res) => {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  res.json({ settings: Object.fromEntries(rows.map(row => [row.key, row.value])) });
});

router.patch('/settings', requireAdmin, (req, res) => {
  const allowed = ['business_name', 'currency'];
  const update = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      const value = String(req.body[key]).trim();
      if (!value) return res.status(400).json({ error: `${key} cannot be empty.` });
      update.run(key, value);
    }
  }
  const rows = db.prepare('SELECT key, value FROM settings').all();
  res.json({ settings: Object.fromEntries(rows.map(row => [row.key, row.value])) });
});

module.exports = router;
