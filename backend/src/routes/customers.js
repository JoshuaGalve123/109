const router = require('express').Router();
const db = require('../db');

router.get('/', (req, res) => {
  const search = `%${String(req.query.search || '').trim()}%`;
  const customers = db.prepare(`
    SELECT c.*, COUNT(o.id) AS order_count,
           COALESCE(SUM(CASE WHEN o.status != 'cancelled' THEN o.total ELSE 0 END), 0) AS lifetime_total
    FROM customers c LEFT JOIN orders o ON o.customer_id = c.id
    WHERE c.name LIKE ? OR c.phone LIKE ? OR c.email LIKE ?
    GROUP BY c.id ORDER BY c.created_at DESC
  `).all(search, search, search);
  res.json({ customers });
});

router.post('/', (req, res) => {
  const name = String(req.body.name || '').trim();
  const phone = String(req.body.phone || '').trim();
  const email = String(req.body.email || '').trim();
  const notes = String(req.body.notes || '').trim();
  if (name.length < 2) return res.status(400).json({ error: 'Customer name must be at least 2 characters.' });
  const result = db.prepare('INSERT INTO customers (name, phone, email, notes) VALUES (?, ?, ?, ?)')
    .run(name, phone || null, email || null, notes || null);
  res.status(201).json({ customer: db.prepare('SELECT * FROM customers WHERE id = ?').get(result.lastInsertRowid) });
});

router.get('/:id', (req, res) => {
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(Number(req.params.id));
  if (!customer) return res.status(404).json({ error: 'Customer not found.' });
  const orders = db.prepare(`SELECT id, order_number, status, payment_status, total, created_at FROM orders WHERE customer_id = ? ORDER BY id DESC`).all(customer.id);
  res.json({ customer, orders });
});

router.patch('/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Customer not found.' });
  const name = String(req.body.name ?? existing.name).trim();
  const phone = String(req.body.phone ?? existing.phone ?? '').trim();
  const email = String(req.body.email ?? existing.email ?? '').trim();
  const notes = String(req.body.notes ?? existing.notes ?? '').trim();
  if (name.length < 2) return res.status(400).json({ error: 'Customer name must be at least 2 characters.' });
  db.prepare('UPDATE customers SET name = ?, phone = ?, email = ?, notes = ? WHERE id = ?').run(name, phone || null, email || null, notes || null, id);
  res.json({ customer: db.prepare('SELECT * FROM customers WHERE id = ?').get(id) });
});


router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid customer ID.' });
  const customer = db.prepare('SELECT id FROM customers WHERE id = ?').get(id);
  if (!customer) return res.status(404).json({ error: 'Customer not found.' });
  const orderCount = db.prepare('SELECT COUNT(*) AS count FROM orders WHERE customer_id = ?').get(id).count;
  if (orderCount > 0) {
    return res.status(409).json({ error: 'This customer has order history and cannot be deleted. Keep the record to preserve transaction history.' });
  }
  db.prepare('DELETE FROM customers WHERE id = ?').run(id);
  res.json({ message: 'Customer deleted.' });
});

module.exports = router;
