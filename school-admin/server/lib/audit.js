const AuditLog = require('../models/AuditLog');
const { roleOf } = require('./roles');

// Recording must never be the reason a request fails. If the write does not
// land the admin still gets their page; the entry is lost and that is the
// lesser harm.
function record(req, action, target = '', meta = {}, actor = null) {
  // Usually whoever the auth middleware recognised. Sign-in is the exception:
  // it happens before that middleware, so the caller passes the admin itself.
  const admin = actor || req.admin;
  if (!admin) return;

  AuditLog.create({
    adminId: admin._id,
    adminName: admin.name,
    adminEmail: admin.email,
    role: roleOf(admin),
    action,
    target,
    meta,
    ip: (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip || '',
  }).catch(err => console.error('[audit] could not record:', err.message));
}

module.exports = { record };
