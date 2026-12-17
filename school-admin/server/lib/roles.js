// Who can see what.
//
// Two jobs use this portal. An academic admin runs the school and may look at
// anything, including what a teacher wrote and what a student said. An account
// manager looks after the account - usage, growth, reports - and has no reason
// to read anyone's conversations, so they get the numbers and not the words.
//
// The older titles are kept because accounts already carry them: principal and
// vice_principal were always the people in charge, so they stay academic
// admins, and coordinator becomes an account manager.

const SUPER_ADMIN = 'super_admin';
const ACCOUNT_MANAGER = 'account_manager';

const ROLES = [SUPER_ADMIN, ACCOUNT_MANAGER];

const LEGACY = {
  principal: SUPER_ADMIN,
  vice_principal: SUPER_ADMIN,
  coordinator: ACCOUNT_MANAGER,
};

const LABELS = {
  [SUPER_ADMIN]: 'Academic Admin',
  [ACCOUNT_MANAGER]: 'Account Manager',
};

/** The role an account effectively has, whichever title it was stored with. */
function roleOf(admin) {
  const raw = admin && admin.role;
  if (ROLES.includes(raw)) return raw;
  return LEGACY[raw] || ACCOUNT_MANAGER;
}

function isSuperAdmin(admin) {
  return roleOf(admin) === SUPER_ADMIN;
}

/** Normalise whatever a form sent into a role we store. */
function normaliseRole(raw) {
  if (ROLES.includes(raw)) return raw;
  return LEGACY[raw] || ACCOUNT_MANAGER;
}

/** Refuse the whole route to anyone but an academic admin. */
function requireSuperAdmin(req, res, next) {
  if (!isSuperAdmin(req.admin)) {
    return res.status(403).json({
      error: 'This is only available to an academic admin.',
      role: roleOf(req.admin),
    });
  }
  next();
}

module.exports = {
  SUPER_ADMIN,
  ACCOUNT_MANAGER,
  ROLES,
  LABELS,
  roleOf,
  isSuperAdmin,
  normaliseRole,
  requireSuperAdmin,
};
