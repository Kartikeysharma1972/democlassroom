const crypto = require('crypto');

// Opens the sign-in token the Moodle plugin issues - the same token Classroom
// AI receives and forwards here for admins.
//
// base64url, no padding; decoded: IV (12) | GCM tag (16) | ciphertext.
// AES-256-GCM, no AAD, keyed on the raw SHA-256 of LMS_TOKEN_SECRET.
// Inside: {"email", "ts"} and optionally "name", "school", "role"/"roles".

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// Kept in step with resolve_lms_role in Classroom AI's backend/auth.py.
const ADMIN_ROLES = new Set(['admin', 'administrator', 'siteadmin', 'site_admin', 'manager',
  'principal', 'schooladmin', 'school_admin', 'super_admin']);

function roleNames(data) {
  let raw = data.roles !== undefined ? data.roles : data.role;
  if (typeof raw === 'string') raw = raw.split(',');
  if (!Array.isArray(raw)) return [];
  return raw.map((r) => String(r).trim().toLowerCase()).filter(Boolean);
}

function adminEmails() {
  return (process.env.LMS_ADMIN_EMAILS || '')
    .split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
}

function openLmsToken(token) {
  const secret = process.env.LMS_TOKEN_SECRET || '';
  if (!secret) return { ok: false, error: 'LMS sign-in is not configured on this server' };

  let blob;
  try {
    blob = Buffer.from(String(token || '').trim(), 'base64url');
  } catch {
    return { ok: false, error: 'Invalid sign-in token' };
  }
  if (blob.length <= 28) return { ok: false, error: 'Invalid sign-in token' };

  const key = crypto.createHash('sha256').update(secret).digest();
  let data;
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, blob.subarray(0, 12));
    decipher.setAuthTag(blob.subarray(12, 28));
    const plain = Buffer.concat([decipher.update(blob.subarray(28)), decipher.final()]);
    data = JSON.parse(plain.toString('utf8'));
  } catch {
    // Wrong key, tampering and truncation all fail here, indistinguishably.
    return { ok: false, error: 'Invalid sign-in token' };
  }
  if (!data || typeof data !== 'object') return { ok: false, error: 'Invalid sign-in token' };

  const email = String(data.email || '').trim().toLowerCase();
  const ts = Number(data.ts);
  if (!EMAIL.test(email) || !Number.isFinite(ts)) return { ok: false, error: 'Invalid sign-in token' };

  const maxAge = Number(process.env.LMS_TOKEN_MAX_AGE) || 600;
  if (Math.abs(Date.now() / 1000 - ts) > maxAge) {
    return { ok: false, error: 'This link has expired. Please open it from the LMS again.' };
  }

  return {
    ok: true,
    email,
    name: String(data.name || data.fullname || '').trim(),
    school: String(data.school || data.school_name || '').trim(),
    // The LMS calls them an admin, or the server's own list does.
    vouchedAdmin: roleNames(data).some((r) => ADMIN_ROLES.has(r)) || adminEmails().includes(email),
  };
}

module.exports = { openLmsToken };
