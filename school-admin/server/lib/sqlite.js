const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dbPath = path.resolve(
  __dirname,
  '..',
  // Default points at the Classroom AI copy that ships in this repo, so a
  // local launch reads real teacher data with nothing to configure. Docker
  // overrides it with CLASSROOM_DB_PATH to the shared volume.
  process.env.CLASSROOM_DB_PATH || '../../classroom-ai/backend/classroomai.db'
);

let db = null;

function getDb() {
  if (db) return db;

  if (!fs.existsSync(dbPath)) {
    console.warn(`SQLite database not found at ${dbPath} - teacher data will be unavailable`);
    return null;
  }

  try {
    db = new Database(dbPath, { readonly: true });
    console.log(`Connected to SQLite database at ${dbPath}`);
    return db;
  } catch (err) {
    console.error('Failed to open SQLite database:', err.message);
    return null;
  }
}

module.exports = { getDb };
