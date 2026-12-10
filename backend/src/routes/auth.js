const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.COOKIE_SECURE === 'true',
  path: '/',
  maxAge: 1000 * 60 * 60 * 12
});

router.post('/login', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !user.active || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }
  const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET || 'development-only-change-this-secret', { expiresIn: '12h' });
  res.cookie('laundry_token', token, cookieOptions());
  res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

router.post('/logout', (_req, res) => {
  res.clearCookie('laundry_token', { httpOnly: true, sameSite: 'lax', secure: process.env.COOKIE_SECURE === 'true', path: '/' });
  res.json({ message: 'Signed out.' });
});

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

router.post('/change-password', requireAuth, (req, res) => {
  const currentPassword = String(req.body.current_password || '');
  const newPassword = String(req.body.new_password || '');
  if (newPassword.length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  const record = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
  if (!record || !bcrypt.compareSync(currentPassword, record.password_hash)) {
    return res.status(400).json({ error: 'Current password is incorrect.' });
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(newPassword, 12), req.user.id);
  res.json({ message: 'Password updated. Sign out and sign in again.' });
});

router.get('/staff', requireAuth, requireAdmin, (_req, res) => {
  const staff = db.prepare('SELECT id, name, email, role, active, created_at FROM users ORDER BY name').all();
  res.json({ staff });
});

router.post('/staff', requireAuth, requireAdmin, (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const role = req.body.role === 'admin' ? 'admin' : 'staff';
  if (!name || !email || password.length < 8) return res.status(400).json({ error: 'Name, valid email, and password (at least 8 characters) are required.' });
  try {
    const result = db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
      .run(name, email, bcrypt.hashSync(password, 12), role);
    res.status(201).json({ id: result.lastInsertRowid, name, email, role });
  } catch (error) {
    if (String(error.message).includes('UNIQUE')) return res.status(409).json({ error: 'That email is already registered.' });
    throw error;
  }
});

module.exports = router;
