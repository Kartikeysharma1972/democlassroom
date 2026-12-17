# One LMS button, three apps

The LMS (cv-edu.codevidhya.com) has one button. Whoever clicks it lands in
the app that fits them, already signed in:

| Signed in to the LMS as | Lands in | App in this repo |
|---|---|---|
| Teacher | Classroom AI dashboard | `backend/` + `frontend/` |
| Student | AI Tutor dashboard | `ai-tutor/` |
| School admin | School Admin Portal | `school-admin/` |

This build is the full curriculum: every CBSE subject, no "Limited Access".

## How it works

1. The button opens Classroom AI (today: `https://aitutor.codevidhya.com`)
   with the Moodle plugin's encrypted `?token=`.
2. Classroom AI opens the token and reads the person's role.
   - Teacher: signed in right there, as before.
   - Student: sent to AI Tutor with the same token.
   - Admin: sent to the School Admin Portal with the same token.
3. AI Tutor and the School Admin Portal open the token themselves with the
   same secret. Nobody can change their role by editing the address: the
   School Admin Portal refuses anyone the token does not vouch for as admin.

## What the LMS plugin has to send

Today the token holds `{"email": ..., "ts": ...}`. Add the role, and if you
can, the name and class:

```json
{"email": "rahul@school.com", "ts": 1797480000, "role": "student", "name": "Rahul Mehta", "grade": 8}
```

- `role`: Moodle's own role name is fine: `student`, `editingteacher` /
  `teacher`, `manager`. A list in `roles` also works; the strongest wins
  (admin over teacher over student).
- `grade`: 1 to 12. Without it a new student starts in Class 6
  (`LMS_DEFAULT_GRADE`) and can change it in the app.
- Same secret, same encryption (AES-256-GCM, key = SHA-256 of the secret,
  `IV | tag | ciphertext`, base64url) as now. Nothing else changes.

Until the plugin sends `role`, everybody keeps landing in Classroom AI as a
teacher, exactly as today, so the apps can be deployed first.

## Deploying (server admin)

### With Docker

```bash
git pull
cp .env.example .env        # first time only; keep your existing .env otherwise
nano .env
docker compose up -d --build
```

Set in `.env`:

| Setting | Value |
|---|---|
| `LMS_TOKEN_SECRET` | the secret the live Classroom AI already uses; the same in all apps |
| `PUBLIC_STUDENT_URL` | public address of AI Tutor, e.g. `https://student.codevidhya.com` |
| `PUBLIC_SCHOOL_ADMIN_URL` | public address of the School Admin Portal, e.g. `https://admin.codevidhya.com` |
| `MONGODB_URI` | MongoDB for AI Tutor and the School Admin Portal (the same one for both) |
| `AI_TUTOR_JWT_SECRET`, `SCHOOL_ADMIN_JWT_SECRET` | any two long random strings |
| `GROQ_API_KEY` | already set for Classroom AI; AI Tutor uses it too |

Then point the two new addresses at the new ports in nginx (or whatever
proxy fronts aitutor.codevidhya.com today), the same way as Classroom AI:

| Address | Port |
|---|---|
| aitutor.codevidhya.com (unchanged) | 8001 |
| student.codevidhya.com | 5000 |
| admin.codevidhya.com | 5001 |

The existing `*.codevidhya.com` certificate covers both new names.

### Without Docker

```bash
# AI Tutor (students), port 5000
cd ai-tutor && npm run install:all
VITE_LMS_ONLY=true VITE_PORTAL_URL=https://cv-edu.codevidhya.com/my/ npm run build
cp server/.env.example server/.env   # fill in MONGODB_URI, JWT_SECRET, GROQ_API_KEY, LMS_TOKEN_SECRET
npm start

# School Admin Portal, port 5001
cd school-admin && npm run install:all && npm run build
cp server/.env.example server/.env   # MONGODB_URI, JWT_SECRET, LMS_TOKEN_SECRET,
                                     # CLASSROOM_DB_PATH = Classroom AI's classroomai.db
NODE_ENV=production npm start
```

And in Classroom AI's `backend/.env` add:

```
LMS_STUDENT_APP_URL=https://student.codevidhya.com
LMS_ADMIN_APP_URL=https://admin.codevidhya.com
```

then rebuild the frontend and restart the backend.

## Checking it works

1. LMS, teacher login, click the button: Classroom AI dashboard, all CBSE
   subjects under Lesson Planner, no "Limited Access" badge.
2. LMS, student login, click: AI Tutor dashboard with the student's own name.
3. LMS, admin login, click: School Admin Portal dashboard.

A student or admin who gets "is not set up on this server yet" means the
matching `LMS_*_APP_URL` is empty in Classroom AI.

## Testing without the LMS

`make-lms-link.py` builds the older signed links. To build an encrypted
token like the plugin's, for any role:

```bash
python -c "import sys,json,time,os,base64,hashlib;from cryptography.hazmat.primitives.ciphers.aead import AESGCM as A;s,p=sys.argv[1],json.loads(sys.argv[2]);p.setdefault('ts',int(time.time()));iv=os.urandom(12);c=A(hashlib.sha256(s.encode()).digest()).encrypt(iv,json.dumps(p).encode(),None);print(base64.urlsafe_b64encode(iv+c[-16:]+c[:-16]).decode().rstrip('='))" "<LMS_TOKEN_SECRET>" '{"email":"test.student@school.com","role":"student","grade":8}'
```

Open `https://aitutor.codevidhya.com/?token=<output>` within ten minutes.
