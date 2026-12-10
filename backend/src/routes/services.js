const router = require('express').Router();
const db = require('../db');
const { requireAdmin } = require('../middleware/auth');
const { asNumber } = require('../utils');

router.get('/', (req, res) => {
  const includeInactive = req.query.all === 'true';
  const services = db.prepare(`SELECT * FROM services ${includeInactive ? '' : 'WHERE active = 1'} ORDER BY name`).all();
  res.json({ services });
});

router.post('/', requireAdmin, (req, res) => {
  const name = String(req.body.name || '').trim();
  const description = String(req.body.description || '').trim();
  const unit = String(req.body.unit || 'kg');
  if (name.length < 2) return res.status(400).json({ error: 'Service name is required.' });
  if (!['kg', 'load', 'piece'].includes(unit)) return res.status(400).json({ error: 'Unit must be kg, load, or piece.' });
  let price;
  try { price = asNumber(req.body.price, 'Price'); } catch (error) { return res.status(400).json({ error: error.message }); }
  const result = db.prepare('INSERT INTO services (name, description, price, unit) VALUES (?, ?, ?, ?)').run(name, description || null, price, unit);
  res.status(201).json({ service: db.prepare('SELECT * FROM services WHERE id = ?').get(result.lastInsertRowid) });
});

router.patch('/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const current = db.prepare('SELECT * FROM services WHERE id = ?').get(id);
  if (!current) return res.status(404).json({ error: 'Service not found.' });
  const name = String(req.body.name ?? current.name).trim();
  const description = String(req.body.description ?? current.description ?? '').trim();
  const unit = String(req.body.unit ?? current.unit);
  const active = req.body.active === undefined ? current.active : (req.body.active ? 1 : 0);
  if (!name || !['kg', 'load', 'piece'].includes(unit)) return res.status(400).json({ error: 'Check the service name and unit.' });
  let price;
  try { price = req.body.price === undefined ? current.price : asNumber(req.body.price, 'Price'); } catch (error) { return res.status(400).json({ error: error.message }); }
  db.prepare('UPDATE services SET name = ?, description = ?, price = ?, unit = ?, active = ? WHERE id = ?')
    .run(name, description || null, price, unit, active, id);
  res.json({ service: db.prepare('SELECT * FROM services WHERE id = ?').get(id) });
});

module.exports = router;
