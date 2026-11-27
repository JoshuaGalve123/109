function asNumber(value, label, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) {
    throw new Error(`${label} must be a number between ${min} and ${max}.`);
  }
  return number;
}

function money(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function makeOrderNumber(id) {
  const date = new Date();
  const ymd = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
  return `L-${ymd}-${String(id).padStart(4, '0')}`;
}

function refreshPaymentStatus(db, orderId) {
  const order = db.prepare('SELECT total FROM orders WHERE id = ?').get(orderId);
  const paid = db.prepare('SELECT COALESCE(SUM(amount), 0) AS paid FROM payments WHERE order_id = ?').get(orderId).paid;
  const status = paid <= 0 ? 'unpaid' : paid + 0.001 >= order.total ? 'paid' : 'partial';
  db.prepare("UPDATE orders SET payment_status = ?, updated_at = datetime('now') WHERE id = ?").run(status, orderId);
  return { paid: money(paid), balance: money(Math.max(0, order.total - paid)), payment_status: status };
}

module.exports = { asNumber, money, makeOrderNumber, refreshPaymentStatus };
