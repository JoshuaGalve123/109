const router = require('express').Router();
const db = require('../db');
const { asNumber, money, makeOrderNumber, refreshPaymentStatus } = require('../utils');

function getOrder(orderId) {
  const order = db.prepare(`
    SELECT o.*, c.name AS customer_name, c.phone AS customer_phone, c.email AS customer_email,
           u.name AS created_by_name,
           COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.order_id = o.id), 0) AS amount_paid
    FROM orders o JOIN customers c ON c.id = o.customer_id
    LEFT JOIN users u ON u.id = o.created_by
    WHERE o.id = ?
  `).get(orderId);
  if (!order) return null;
  order.balance = money(Math.max(0, order.total - order.amount_paid));
  order.items = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id').all(orderId);
  order.payments = db.prepare(`SELECT p.*, u.name AS received_by_name FROM payments p LEFT JOIN users u ON u.id = p.received_by WHERE p.order_id = ? ORDER BY p.id DESC`).all(orderId);
  order.notifications = db.prepare('SELECT id, provider, recipient, status, provider_message_id, error_message, created_at FROM notification_logs WHERE order_id = ? ORDER BY id DESC LIMIT 5').all(orderId);
  return order;
}

router.get('/', (req, res) => {
  const search = `%${String(req.query.search || '').trim()}%`;
  const status = String(req.query.status || '').trim();
  const allowed = ['received', 'washing', 'ready', 'picked_up', 'cancelled'];
  const statusFilter = allowed.includes(status) ? status : null;
  const orders = db.prepare(`
    SELECT o.id, o.order_number, o.status, o.payment_status, o.total, o.due_at, o.created_at,
      c.name AS customer_name, c.phone AS customer_phone,
      COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.order_id = o.id), 0) AS amount_paid
    FROM orders o JOIN customers c ON c.id = o.customer_id
    WHERE (o.order_number LIKE ? OR c.name LIKE ? OR c.phone LIKE ?)
      AND (? IS NULL OR o.status = ?)
    ORDER BY o.id DESC LIMIT 250
  `).all(search, search, search, statusFilter, statusFilter).map(order => ({ ...order, balance: money(Math.max(0, order.total - order.amount_paid)) }));
  res.json({ orders });
});

router.post('/', (req, res) => {
  const customerId = Number(req.body.customer_id);
  const customer = db.prepare('SELECT id FROM customers WHERE id = ?').get(customerId);
  if (!customer) return res.status(400).json({ error: 'Select a valid customer.' });
  if (!Array.isArray(req.body.items) || req.body.items.length === 0) return res.status(400).json({ error: 'Add at least one service to the order.' });

  const preparedItems = [];
  let subtotal = 0;
  try {
    for (const item of req.body.items) {
      const serviceId = Number(item.service_id);
      const service = db.prepare('SELECT * FROM services WHERE id = ? AND active = 1').get(serviceId);
      if (!service) throw new Error('One of the selected services is unavailable. Refresh the page and try again.');
      const quantity = asNumber(item.quantity, 'Quantity', { min: 1, max: 100000 });

        if (service.unit === 'load' && !Number.isInteger(quantity)) {
        throw new Error('Load quantity must be a whole number.');
}
      const lineTotal = money(quantity * service.price);
      subtotal += lineTotal;
      preparedItems.push({ service, quantity, lineTotal });
    }
    subtotal = money(subtotal);
    const discount = asNumber(req.body.discount ?? 0, 'Discount', { min: 0, max: subtotal });
    const total = money(subtotal - discount);
    const notes = String(req.body.notes || '').trim();
    const dueAt = req.body.due_at ? String(req.body.due_at) : null;
    if (dueAt && !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(dueAt)) throw new Error('Due date must use YYYY-MM-DD or YYYY-MM-DDTHH:MM format.');

    const createOrder = db.transaction(() => {
      const insert = db.prepare(`INSERT INTO orders (order_number, customer_id, subtotal, discount, total, notes, due_at, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
      const result = insert.run(`TEMP-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, customerId, subtotal, discount, total, notes || null, dueAt, req.user.id);
      const id = Number(result.lastInsertRowid);
      const orderNumber = makeOrderNumber(id);
      db.prepare('UPDATE orders SET order_number = ? WHERE id = ?').run(orderNumber, id);
      const insertItem = db.prepare(`INSERT INTO order_items (order_id, service_id, service_name, unit, quantity, unit_price, line_total)
        VALUES (?, ?, ?, ?, ?, ?, ?)`);
      for (const item of preparedItems) insertItem.run(id, item.service.id, item.service.name, item.service.unit, item.quantity, item.service.price, item.lineTotal);
      return id;
    });
    const orderId = createOrder();
    res.status(201).json({ order: getOrder(orderId) });
  } catch (error) {
    res.status(400).json({ error: error.message || 'Could not create the order.' });
  }
});

router.get('/:id', (req, res) => {
  const order = getOrder(Number(req.params.id));
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  res.json({ order });
});

router.patch('/:id/status', (req, res) => {
  const id = Number(req.params.id);
  const order = db.prepare('SELECT id, status FROM orders WHERE id = ?').get(id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  const valid = ['received', 'washing', 'ready', 'picked_up', 'cancelled'];
  const status = String(req.body.status || '');
  if (!valid.includes(status)) return res.status(400).json({ error: 'Invalid order status.' });
  if (status === 'cancelled') {
    const payments = db.prepare('SELECT COUNT(*) AS count FROM payments WHERE order_id = ?').get(id).count;
    if (payments > 0) return res.status(400).json({ error: 'This order has recorded payments. Handle the payment or refund before cancelling it.' });
  }
  db.prepare("UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, id);
  res.json({ order: getOrder(id) });
});

router.post('/:id/payments', (req, res) => {
  const id = Number(req.params.id);
  const order = db.prepare('SELECT id, total, status FROM orders WHERE id = ?').get(id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  if (order.status === 'cancelled') return res.status(400).json({ error: 'Payments cannot be added to a cancelled order.' });
  let amount;
try {
  amount = asNumber(req.body.amount, 'Payment amount', { min: 1 });

  if (!Number.isInteger(amount)) {
    throw new Error('Payment amount must be a whole number.');
  }

  amount = money(amount);
} catch (error) {
  return res.status(400).json({ error: error.message });
}
  const paymentMethod = String(req.body.method || 'cash');
  const methods = ['cash', 'gcash'];
  if (!methods.includes(paymentMethod)) return res.status(400).json({ error: 'Select a valid payment method.' });
  const paidBefore = db.prepare('SELECT COALESCE(SUM(amount), 0) AS paid FROM payments WHERE order_id = ?').get(id).paid;
  const balance = money(order.total - paidBefore);

if (Math.abs(amount - balance) > 0.001) {
  return res.status(400).json({
    error: `Full payment is required. Remaining balance: ${balance.toFixed(2)}.`
  });
}
  const reference = String(req.body.reference || '').trim();
  db.prepare('INSERT INTO payments (order_id, amount, method, reference, received_by) VALUES (?, ?, ?, ?, ?)')
    .run(id, amount, paymentMethod, reference || null, req.user.id);
  const paymentSummary = refreshPaymentStatus(db, id);
  res.status(201).json({ order: getOrder(id), payment_summary: paymentSummary });
});


// Send a ready-for-pickup email through Resend. The API key stays on the backend.
router.post('/:id/notify-ready', async (req, res) => {
  const id = Number(req.params.id);
  const order = getOrder(id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  if (order.status !== 'ready') return res.status(400).json({ error: 'Only orders marked Ready can be emailed.' });
  if (!order.customer_email) return res.status(400).json({ error: 'This customer does not have an email address.' });
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
    return res.status(503).json({ error: 'Email integration is not configured. Add RESEND_API_KEY and EMAIL_FROM to backend/.env.' });
  }

  const businessName = db.prepare("SELECT value FROM settings WHERE key = 'business_name'").get()?.value || 'Laundry Shop';
  const subject = `Your laundry order ${order.order_number} is ready`;
  const html = `<div style="font-family:Arial,sans-serif;line-height:1.6"><h2>${escapeHtml(businessName)}</h2><p>Hello ${escapeHtml(order.customer_name)},</p><p>Your laundry order <strong>${escapeHtml(order.order_number)}</strong> is ready for pickup.</p><p>Total: ₱${Number(order.total).toFixed(2)}<br>Remaining balance: ₱${Number(order.balance).toFixed(2)}</p><p>Thank you for choosing us.</p></div>`;
  let status = 'failed';
  let providerMessageId = null;
  let errorMessage = null;
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [order.customer_email], subject, html })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.message || payload.error || `Resend returned HTTP ${response.status}.`);
    status = 'sent';
    providerMessageId = payload.id || null;
  } catch (error) {
    errorMessage = String(error.message || 'Email could not be sent.').slice(0, 500);
  }

  db.prepare(`INSERT INTO notification_logs (order_id, provider, recipient, status, provider_message_id, error_message, created_by)
    VALUES (?, 'resend', ?, ?, ?, ?, ?)`).run(id, order.customer_email, status, providerMessageId, errorMessage, req.user.id);
  const updatedOrder = getOrder(id);
  if (status === 'failed') return res.status(502).json({ error: `Email sending failed: ${errorMessage}`, order: updatedOrder });
  res.json({ message: 'Ready-for-pickup email sent.', order: updatedOrder });
});

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

module.exports = router;
