const express = require('express');
const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');
const auth = require('../middleware/auth');
const { roleOf, normaliseRole, LABELS } = require('../lib/roles');
const { record } = require('../lib/audit');
const crypto = require('crypto');
const { openLmsToken } = require('../lib/lmsToken');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'admin_secret_change_in_production';

// POST /api/auth/setup - First-time admin creation
router.post('/setup', async (req, res) => {
  try {
    const { name, email, password, school, role, setupKey } = req.body;

    // Verify setup key
    const ADMIN_SETUP_KEY = process.env.ADMIN_SETUP_KEY || 'codevidhya_admin_2024';
    if (setupKey !== ADMIN_SETUP_KEY) {
      return res.status(403).json({ error: 'Invalid setup key' });
    }

    // Check if admin already exists with this email
    const existing = await Admin.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(400).json({ error: 'Admin with this email already exists' });
    }

    const admin = new Admin({
      name,
      email,
      password,
      school,
      role: normaliseRole(role),
    });

    await admin.save();

    const token = jwt.sign({ id: admin._id }, JWT_SECRET, { expiresIn: '7d' });

    res.status(201).json({
      token,
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        school: admin.school,
        role: roleOf(admin),
        role_label: LABELS[roleOf(admin)],
      },
    });
  } catch (err) {
    console.error('Setup error:', err);
    res.status(500).json({ error: 'Server error during setup' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const admin = await Admin.findOne({ email: email.toLowerCase() });
    if (!admin) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const isMatch = await admin.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = jwt.sign({ id: admin._id }, JWT_SECRET, { expiresIn: '7d' });

    // Sign-in happens before the auth middleware, so the admin is handed over.
    record(req, 'signed in', '', {}, admin);

    res.json({
      token,
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        school: admin.school,
        role: roleOf(admin),
        role_label: LABELS[roleOf(admin)],
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Server error during login' });
  }
});

// POST /api/auth/lms-token - sign-in from the LMS button.
// Classroom AI receives the click, sees an admin and forwards the same
// encrypted token here. An existing admin account is simply signed in. A new
// one is made only when the LMS itself says admin (or LMS_ADMIN_EMAILS lists
// the address) - a teacher or student who reaches this route gets nothing.
router.post('/lms-token', async (req, res) => {
  try {
    const opened = openLmsToken(req.body && req.body.token);
    if (!opened.ok) return res.status(403).json({ error: opened.error });

    let admin = await Admin.findOne({ email: opened.email });
    if (!admin) {
      if (!opened.vouchedAdmin) {
        return res.status(403).json({ error: 'This account is not a school admin.' });
      }
      admin = await new Admin({
        name: opened.name || opened.email.split('@')[0],
        email: opened.email,
        password: crypto.randomBytes(24).toString('hex'),
        school: opened.school || process.env.LMS_DEFAULT_SCHOOL || 'Codevidhya',
        role: normaliseRole(process.env.LMS_ADMIN_ROLE || 'super_admin'),
      }).save();
    }

    const token = jwt.sign({ id: admin._id }, JWT_SECRET, { expiresIn: '7d' });
    record(req, 'signed in', 'from the LMS', {}, admin);

    res.json({
      token,
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        school: admin.school,
        role: roleOf(admin),
        role_label: LABELS[roleOf(admin)],
      },
    });
  } catch (err) {
    console.error('LMS sign-in error:', err);
    res.status(500).json({ error: 'Server error during sign-in' });
  }
});

// GET /api/auth/me
router.get('/me', auth, async (req, res) => {
  try {
    res.json({
      admin: {
        id: req.admin._id,
        name: req.admin.name,
        email: req.admin.email,
        school: req.admin.school,
        role: roleOf(req.admin),
        role_label: LABELS[roleOf(req.admin)],
      },
    });
  } catch (err) {
    console.error('Auth me error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
