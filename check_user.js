const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const id = process.argv[2];
if (!id) { console.error('Usage: node check_user.js <student_id>'); process.exit(1); }
const dbFile = path.join(__dirname, 'data', 'election.sqlite');
const db = new sqlite3.Database(dbFile, sqlite3.OPEN_READONLY, (err) => {
  if (err) { console.error('DB open error:', err.message); process.exit(2); }
});

db.get('SELECT * FROM Students WHERE student_id = ?', [id], (err, row) => {
  if (err) { console.error('Query error:', err.message); process.exit(3); }
  if (!row) { console.log('NOT_FOUND'); process.exit(0); }
  console.log(JSON.stringify(row));
  process.exit(0);
});
