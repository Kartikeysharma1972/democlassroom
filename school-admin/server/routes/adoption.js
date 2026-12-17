const express = require('express');
const auth = require('../middleware/auth');
const { getDb } = require('../lib/sqlite');

const router = express.Router();

router.use(auth);

// Classroom AI files every saved generation under "teacher-<user id>".
const JOIN = "LEFT JOIN chat_history ch ON ch.teacher_id = 'teacher-' || CAST(u.id AS TEXT)";

const daysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
};

// Who is actually using the thing.
//
// The analytics pages rank the busiest teachers, which answers the opposite
// question to the one that matters when a school is paying: of the staff who
// have accounts, who has stopped, and who never began? Those are the names
// worth a conversation, and nothing else here surfaces them.
//
// GET /api/adoption?idle=14
router.get('/', (req, res) => {
  const db = getDb();
  if (!db) return res.json({ groups: [], totals: {}, idle_days: 14 });

  const idleDays = Math.min(180, Math.max(1, parseInt(req.query.idle) || 14));

  try {
    const rows = db.prepare(`
      SELECT u.id, u.name, u.email, u.school_name, u.created_at, u.last_login,
             COUNT(ch.id)                        AS lessons,
             COUNT(DISTINCT ch.tool_name)        AS tools_used,
             COUNT(DISTINCT DATE(ch.created_at)) AS active_days,
             MAX(ch.created_at)                  AS last_activity
      FROM users u
      ${JOIN}
      GROUP BY u.id
      ORDER BY last_activity DESC NULLS LAST, u.created_at DESC
    `).all();

    const cutoff = daysAgo(idleDays);
    const recently = daysAgo(7);

    const groups = { active: [], slipping: [], idle: [], never: [] };

    for (const r of rows) {
      const row = {
        ...r,
        days_since: r.last_activity
          ? Math.floor((Date.now() - new Date(r.last_activity.replace(' ', 'T') + 'Z')) / 86400000)
          : null,
      };

      if (!r.lessons) groups.never.push(row);
      else if (r.last_activity >= recently) groups.active.push(row);
      else if (r.last_activity >= cutoff) groups.slipping.push(row);
      else groups.idle.push(row);
    }

    const total = rows.length;
    const using = total - groups.never.length;

    res.json({
      idle_days: idleDays,
      groups,
      totals: {
        teachers: total,
        active_this_week: groups.active.length,
        slipping: groups.slipping.length,
        idle: groups.idle.length,
        never_started: groups.never.length,
        // Of everyone with an account, how many have ever generated anything.
        adoption_pct: total ? Math.round((using / total) * 1000) / 10 : 0,
      },
    });
  } catch (err) {
    console.error('Adoption error:', err.message);
    res.status(500).json({ error: 'Failed to work out adoption' });
  }
});

module.exports = router;
