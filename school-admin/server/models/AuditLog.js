const mongoose = require('mongoose');

// Who looked at what.
//
// Once two roles exist, "an academic admin may read anything" is only half an
// answer - the other half is that it leaves a trace. This records the handful
// of actions worth answering for later: signing in, opening someone's work or
// conversations, and changing who has access. Ordinary browsing is not
// recorded; a log nobody can read through is the same as no log.

const auditLogSchema = new mongoose.Schema({
  adminId:   { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  adminName: { type: String, default: '' },
  adminEmail:{ type: String, default: '' },
  role:      { type: String, default: '' },

  // A short verb phrase, e.g. "viewed teacher material".
  action:    { type: String, required: true },
  // What it was done to, in words a person can read.
  target:    { type: String, default: '' },
  // Anything else worth keeping, kept small on purpose.
  meta:      { type: Object, default: {} },

  ip:        { type: String, default: '' },
  at:        { type: Date, default: Date.now, index: true },
});

// Nobody needs a year of this, and it is personal data in its own right.
auditLogSchema.index({ at: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema, 'audit_logs');
