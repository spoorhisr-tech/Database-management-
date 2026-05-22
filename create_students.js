const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const crypto = require('crypto');

// Usage: node create_students.js <prefix> <start> <count> <department> <password>
// Example: node create_students.js 2026 1 50 CSE pass123

const [,, prefix, startStr, countStr, department = 'CSE', password = 'pass123'] = process.argv;
if (!prefix || !startStr || !countStr) {
  console.error('Usage: node create_students.js <prefix> <start> <count> <department> <password>');
  process.exit(1);
}

const start = parseInt(startStr, 10);
const count = parseInt(countStr, 10);
if (isNaN(start) || isNaN(count) || count <= 0) {
  console.error('Invalid start or count.');
  process.exit(1);
}

const dbFile = path.join(__dirname, 'data', 'election.sqlite');
const db = new sqlite3.Database(dbFile, sqlite3.OPEN_READWRITE | sqlite3.OPEN_CREATE, (err) => {
  if (err) { console.error('DB open error:', err.message); process.exit(2); }
});

const hashed = (pw) => crypto.createHash('sha256').update(pw).digest('hex');

(async () => {
  const pwdHash = hashed(password);
  const insert = db.prepare('INSERT OR IGNORE INTO Students (student_id, name, department, password) VALUES (?, ?, ?, ?)');

  db.serialize(() => {
    db.run('BEGIN TRANSACTION');
    let added = 0;
    let skipped = 0;
    for (let i = 0; i < count; i++) {
      const num = (start + i).toString().padStart(4, '0');
      const student_id = `${prefix}${num}`;
      const name = `Student ${student_id}`;
      insert.run([student_id, name, department, pwdHash], function(err) {
        if (err) {
          skipped++;
        } else {
          if (this && this.changes === 1) added++;
          else skipped++;
        }
      });
    }

    db.run('COMMIT', () => {
      insert.finalize(() => {
        console.log(`Finished: attempted=${count}, added=${added}, skipped=${skipped}`);
        db.close();
      });
    });
  });
})();
