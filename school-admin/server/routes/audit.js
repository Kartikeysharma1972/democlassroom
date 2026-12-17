const express = require('express');
const auth = require('../middleware/auth');
const { requireSuperAdmin } = require('../lib/roles');
const AuditLog = require('../models/AuditLog');

const router = express.Router();

// Reading the log is itself an academic-admin matter: it names who looked at
// whose work.
router.use(auth, requireSuperAdmin);

// GET /api/audit?page=1&limit=50&action=&admin=
router.get('/', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit) || 50));

    const where = {};
    if (req.query.action) where.action = req.query.action;
    if (req.query.admin) where.adminEmail = req.query.admin;
    if (req.query.days) {
      const since = new Date();
      since.setDate(since.getDate() - (parseInt(req.query.days) || 30));
      where.at = { $gte: since };
    }

    const [entries, total, actions] = await Promise.all([
      AuditLog.find(where).sort({ at: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      AuditLog.countDocuments(where),
      AuditLog.distinct('action'),
    ]);

    res.json({
      entries,
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
      actions: actions.sort(),
    });
  } catch (err) {
    console.error('Audit list error:', err.message);
    res.status(500).json({ error: 'Failed to load the audit log' });
  }
});

module.exports = router;
