import base64
import hashlib
import hmac
import os
import re
import secrets
import json
import time
import sqlite3
from pathlib import Path

# Same file as database.py — see the note there about CLASSROOM_DB_PATH.
DB_PATH = Path(os.environ.get("CLASSROOM_DB_PATH") or Path(__file__).parent / "classroomai.db")
TOKEN_EXPIRY = 60 * 60 * 24 * 30  # 30 days


def _get_conn():
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def init_auth_tables():
    conn = _get_conn()
    c = conn.cursor()
    c.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            salt TEXT NOT NULL,
            school_name TEXT DEFAULT '',
            role TEXT DEFAULT 'teacher',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            last_login TIMESTAMP
        )
    ''')
    c.execute('''
        CREATE TABLE IF NOT EXISTS auth_tokens (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            token TEXT UNIQUE NOT NULL,
            expires_at INTEGER NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(user_id) REFERENCES users(id)
        )
    ''')
    conn.commit()
    conn.close()


def _md5(value: str) -> str:
    return hashlib.md5(value.encode()).hexdigest()


def _hash_password(password: str, salt: str) -> str:
    return hashlib.sha256((password + salt).encode()).hexdigest()


def register_user(name: str, email: str, password: str, school_name: str = "") -> dict:
    email = email.strip().lower()
    if len(password) < 6:
        return {"success": False, "error": "Password must be at least 6 characters"}
    if not name.strip():
        return {"success": False, "error": "Name is required"}
    if not email or "@" not in email:
        return {"success": False, "error": "Valid email is required"}

    conn = _get_conn()
    c = conn.cursor()

    c.execute("SELECT id FROM users WHERE email = ?", (email,))
    if c.fetchone():
        conn.close()
        return {"success": False, "error": "An account with this email already exists"}

    salt = secrets.token_hex(16)
    password_hash = _hash_password(password, salt)

    c.execute(
        "INSERT INTO users (name, email, password_hash, salt, school_name) VALUES (?, ?, ?, ?, ?)",
        (name.strip(), email, password_hash, salt, school_name.strip())
    )
    conn.commit()
    user_id = c.lastrowid

    token = _create_token(conn, user_id)
    conn.close()

    return {
        "success": True,
        "token": token,
        "user": {"id": user_id, "name": name.strip(), "email": email, "school_name": school_name.strip()}
    }


def _credential_matches(supplied: str, row) -> bool:
    """True when `supplied` unlocks `row`, whether it is the password or its MD5.

    An account the LMS created holds the MD5 as its secret, because that is all
    the link ever carried. Accepting the MD5 of whatever was typed as well means
    the same teacher can also sign in on the form with their real password.
    """
    salt = row["salt"]
    stored = row["password_hash"]
    return (
        _hash_password(supplied, salt) == stored
        or _hash_password(_md5(supplied), salt) == stored
    )


# The LMS signs each link with a secret both sides hold. Nothing about the
# teacher's password travels, and a link is only good for a couple of minutes.
#
# Read when used, not at import: this module is imported before main.py calls
# load_dotenv(), so reading it here at import time would always find nothing.
def _lms_secret() -> str:
    return os.environ.get("LMS_SHARED_SECRET", "")


def _lms_max_age() -> int:
    try:
        return int(os.environ.get("LMS_LINK_MAX_AGE", "120"))
    except ValueError:
        return 120

_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def verify_lms_link(email: str, ts, sig: str) -> dict:
    """Check an LMS link and return the teacher it names.

    The LMS builds the signature as

        hash_hmac('sha256', email + '|' + ts, secret)

    so the same string is rebuilt here and compared in constant time. A link
    older than LMS_LINK_MAX_AGE seconds is refused, which is what stops one
    being saved and reused later.
    """
    secret = _lms_secret()
    if not secret:
        return {"success": False, "error": "LMS sign-in is not configured on this server"}

    email = (email or "").strip().lower()
    sig = (sig or "").strip().lower()

    try:
        ts = int(ts)
    except (TypeError, ValueError):
        return {"success": False, "error": "Invalid or expired link"}

    if not _EMAIL.match(email) or not sig:
        return {"success": False, "error": "Invalid or expired link"}

    expected = hmac.new(
        secret.encode(),
        f"{email}|{ts}".encode(),
        hashlib.sha256,
    ).hexdigest()

    # compare_digest, not ==, so a wrong signature cannot be guessed a
    # character at a time from how long the comparison takes.
    if not hmac.compare_digest(expected, sig):
        return {"success": False, "error": "Invalid or expired link"}

    if abs(time.time() - ts) > _lms_max_age():
        return {"success": False, "error": "This link has expired. Please open it from the LMS again."}

    return {"success": True, "email": email}


def _lms_token_key() -> bytes:
    """The AES key, which is SHA-256 of the secret both sides hold.

    Per the Moodle plugin: key = hash('sha256', $secret, true) - the raw 32
    bytes, not the hex of them.
    """
    secret = os.environ.get("LMS_TOKEN_SECRET") or os.environ.get("LMS_SHARED_SECRET") or ""
    return hashlib.sha256(secret.encode()).digest() if secret else b""


def _lms_token_max_age() -> int:
    try:
        return int(os.environ.get("LMS_TOKEN_MAX_AGE", "600"))
    except ValueError:
        return 600


def _decrypt_lms_token(token: str) -> dict:
    """Open a sign-in token from the Moodle plugin.

    base64url, no padding, and once decoded:

        IV (12 bytes) | GCM tag (16) | ciphertext (the rest)

    AES-256-GCM with no AAD. Note the tag sits in the middle, where PHP's
    openssl_decrypt wants it as its own argument; Python expects it appended
    to the ciphertext, so the two are put back together here.

    Inside is {"email": ..., "ts": unix seconds}, optionally with "role",
    "name", "school" and "grade".
    """
    key = _lms_token_key()
    if not key:
        return {"success": False, "error": "LMS token sign-in is not configured on this server"}

    token = (token or "").strip()
    try:
        blob = base64.urlsafe_b64decode(token + "=" * (-len(token) % 4))
    except Exception:
        return {"success": False, "error": "Invalid sign-in token"}

    if len(blob) <= 28:
        return {"success": False, "error": "Invalid sign-in token"}

    iv, tag, cipher = blob[:12], blob[12:28], blob[28:]

    try:
        from cryptography.hazmat.primitives.ciphers.aead import AESGCM
        plain = AESGCM(key).decrypt(iv, cipher + tag, None)
    except Exception:
        # A wrong key, a tampered token and a truncated one all land here:
        # GCM authenticates before it decrypts, so none of them can be told
        # apart, and none of them should be.
        return {"success": False, "error": "Invalid sign-in token"}

    try:
        data = json.loads(plain.decode("utf-8"))
        if not isinstance(data, dict):
            raise ValueError
    except (UnicodeDecodeError, ValueError):
        return {"success": False, "error": "Invalid sign-in token"}

    email = str(data.get("email") or "").strip().lower()
    if not _EMAIL.match(email):
        return {"success": False, "error": "Invalid sign-in token"}

    try:
        ts = int(data["ts"])
    except (KeyError, TypeError, ValueError):
        return {"success": False, "error": "Invalid sign-in token"}

    if abs(time.time() - ts) > _lms_token_max_age():
        return {"success": False,
                "error": "This link has expired. Please open it from the LMS again."}

    return {
        "success": True,
        "email": email,
        "name": str(data.get("name") or data.get("fullname") or "").strip(),
        "school_name": str(data.get("school") or data.get("school_name") or "").strip(),
        "role": resolve_lms_role(data, email),
    }


# One LMS button serves everybody, so who the person is decides which app
# they land in. Moodle's own role names are accepted alongside plain ones.
_ADMIN_ROLES = {"admin", "administrator", "siteadmin", "site_admin", "manager",
                "principal", "schooladmin", "school_admin", "super_admin"}
_TEACHER_ROLES = {"teacher", "editingteacher", "noneditingteacher", "coursecreator", "staff"}
_STUDENT_ROLES = {"student", "learner"}


def resolve_lms_role(data: dict, email: str) -> str:
    """Decide admin, teacher or student for someone the LMS sent.

    The token's own "role" (a string, possibly comma-separated) or "roles"
    (a list) wins, the strongest role first - a teacher who is also enrolled
    as a student is a teacher. A token with no role falls back to the
    LMS_ADMIN_EMAILS list, then to LMS_DEFAULT_ROLE (teacher), which is what
    every LMS sign-in meant before roles were sent at all.
    """
    raw = data.get("roles")
    if raw is None:
        raw = data.get("role")
    if isinstance(raw, str):
        raw = raw.split(",")
    names = {str(r).strip().lower() for r in (raw or []) if str(r).strip()}

    if names & _ADMIN_ROLES:
        return "admin"
    if names & _TEACHER_ROLES:
        return "teacher"
    if names & _STUDENT_ROLES:
        return "student"

    admins = {e.strip().lower() for e in os.environ.get("LMS_ADMIN_EMAILS", "").split(",") if e.strip()}
    if email in admins:
        return "admin"

    default = os.environ.get("LMS_DEFAULT_ROLE", "teacher").strip().lower()
    return default if default in ("admin", "teacher", "student") else "teacher"


# Where students and admins are sent. Each app opens the same token itself
# with the same secret, so nothing new has to be trusted on the way.
_ROLE_APP_ENV = {"student": "LMS_STUDENT_APP_URL", "admin": "LMS_ADMIN_APP_URL"}


def lms_token_sign_in(token: str) -> dict:
    """Sign in from an encrypted LMS token, or say which app the person belongs in.

    Teachers are signed in here, their account made on first arrival.
    Students and admins get back the address of their own app, carrying the
    same token, and are signed in there instead.
    """
    opened = _decrypt_lms_token(token)
    if not opened["success"]:
        return opened

    role = opened["role"]
    if role in _ROLE_APP_ENV:
        base = os.environ.get(_ROLE_APP_ENV[role], "").strip().rstrip("/")
        if not base:
            label = "student" if role == "student" else "admin"
            return {"success": False,
                    "error": f"The {label} app is not set up on this server yet. Please contact your school admin."}
        from urllib.parse import quote
        return {"success": True, "role": role,
                "redirect": f"{base}/?token={quote(token.strip(), safe='')}"}

    result = _sign_in_email(opened["email"], opened["name"], opened["school_name"])
    if result.get("success"):
        result["role"] = "teacher"
    return result


def lms_sign_in(email: str, ts, sig: str, name: str = "", school_name: str = "") -> dict:
    """Sign a teacher in from a signed LMS link, making their account if needed."""
    checked = verify_lms_link(email, ts, sig)
    if not checked["success"]:
        return checked

    return _sign_in_email(checked["email"], name, school_name)


def _sign_in_email(email: str, name: str = "", school_name: str = "") -> dict:
    """Find or create the teacher with this address and hand back a session.

    Reached only once something else has established that the LMS really did
    vouch for this address - a verified signature, or a token that opened with
    the shared key.
    """
    conn = _get_conn()
    c = conn.cursor()

    c.execute("SELECT id, name, email, school_name FROM users WHERE email = ?", (email,))
    row = c.fetchone()

    if row:
        c.execute("UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?", (row["id"],))
        conn.commit()
        token = _create_token(conn, row["id"])
        user = {"id": row["id"], "name": row["name"], "email": row["email"], "school_name": row["school_name"]}
        conn.close()
        return {"success": True, "token": token, "user": user, "created": False}

    # First arrival. There is no password to store - this teacher only ever
    # reaches us through a signed link - so the slot gets an unguessable value
    # rather than anything derived from what the link carried.
    salt = secrets.token_hex(16)
    display = (name or "").strip() or email.split("@")[0]
    c.execute(
        "INSERT INTO users (name, email, password_hash, salt, school_name, last_login) "
        "VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)",
        (display, email, _hash_password(secrets.token_urlsafe(32), salt), salt, (school_name or "").strip()),
    )
    conn.commit()
    user_id = c.lastrowid
    token = _create_token(conn, user_id)
    conn.close()

    return {
        "success": True,
        "token": token,
        "user": {"id": user_id, "name": display, "email": email, "school_name": (school_name or "").strip()},
        "created": True,
    }


def lms_login(username: str, password: str = "", name: str = "", school_name: str = "",
              password_md5: str = "") -> dict:
    """Sign in whoever the LMS sent, making them an account on first arrival.

    Teachers live in the LMS, not here, so the first time one follows the link
    from it there is nobody to sign in as. Rather than turn them away, their
    account is created from what the link carried. On every later visit it is
    an ordinary sign-in, so a wrong password is still refused - the account
    only appears once.

    The usual sign-up rules (an address with an @, six characters) do not apply:
    the LMS decides what a username and password look like, not us.
    """
    username = (username or "").strip().lower()

    # The LMS may send the password already hashed so it never travels in the
    # clear. MD5 cannot be reversed, and it does not need to be: the hash is
    # simply what we treat as the secret, and the same hash arrives every time.
    credential = (password_md5 or "").strip().lower() or (password or "")
    if not username or not credential:
        return {"success": False, "error": "Missing username or password"}

    conn = _get_conn()
    c = conn.cursor()

    c.execute("SELECT id, name, email, password_hash, salt, school_name FROM users WHERE email = ?", (username,))
    row = c.fetchone()

    if row:
        if not _credential_matches(credential, row):
            conn.close()
            return {"success": False, "error": "Invalid username or password"}

        c.execute("UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?", (row["id"],))
        conn.commit()
        token = _create_token(conn, row["id"])
        user = {"id": row["id"], "name": row["name"], "email": row["email"], "school_name": row["school_name"]}
        conn.close()
        return {"success": True, "token": token, "user": user, "created": False}

    salt = secrets.token_hex(16)
    display = (name or "").strip() or username.split("@")[0]
    c.execute(
        "INSERT INTO users (name, email, password_hash, salt, school_name, last_login) "
        "VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)",
        (display, username, _hash_password(credential, salt), salt, (school_name or "").strip()),
    )
    conn.commit()
    user_id = c.lastrowid
    token = _create_token(conn, user_id)
    conn.close()

    return {
        "success": True,
        "token": token,
        "user": {"id": user_id, "name": display, "email": username, "school_name": (school_name or "").strip()},
        "created": True,
    }


def login_user(email: str, password: str) -> dict:
    email = email.strip().lower()
    conn = _get_conn()
    c = conn.cursor()

    c.execute("SELECT id, name, email, password_hash, salt, school_name FROM users WHERE email = ?", (email,))
    row = c.fetchone()

    if not row:
        conn.close()
        return {"success": False, "error": "Invalid email or password"}

    if not _credential_matches(password, row):
        conn.close()
        return {"success": False, "error": "Invalid email or password"}

    c.execute("UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?", (row["id"],))
    conn.commit()

    token = _create_token(conn, row["id"])
    conn.close()

    return {
        "success": True,
        "token": token,
        "user": {"id": row["id"], "name": row["name"], "email": row["email"], "school_name": row["school_name"]}
    }


def _create_token(conn, user_id: int) -> str:
    token = secrets.token_urlsafe(48)
    expires_at = int(time.time()) + TOKEN_EXPIRY
    c = conn.cursor()
    c.execute(
        "INSERT INTO auth_tokens (user_id, token, expires_at) VALUES (?, ?, ?)",
        (user_id, token, expires_at)
    )
    conn.commit()
    return token


def verify_token(token: str) -> dict | None:
    if not token:
        return None
    conn = _get_conn()
    c = conn.cursor()
    c.execute("""
        SELECT u.id, u.name, u.email, u.school_name, t.expires_at
        FROM auth_tokens t JOIN users u ON t.user_id = u.id
        WHERE t.token = ?
    """, (token,))
    row = c.fetchone()
    conn.close()

    if not row:
        return None
    if int(time.time()) > row["expires_at"]:
        return None

    return {"id": row["id"], "name": row["name"], "email": row["email"], "school_name": row["school_name"]}


def logout_user(token: str):
    conn = _get_conn()
    c = conn.cursor()
    c.execute("DELETE FROM auth_tokens WHERE token = ?", (token,))
    conn.commit()
    conn.close()


init_auth_tables()
