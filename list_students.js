const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbFile = path.join(__dirname, 'data', 'election.sqlite');
const db = new sqlite3.Database(dbFile, sqlite3.OPEN_READONLY, (err) => {
  if (err) { console.error('DB open error:', err.message); process.exit(2); }
});

db.all('SELECT student_id, name, department, has_voted FROM Students ORDER BY student_id', [], (err, rows) => {
  if (err) { console.error('Query error:', err.message); process.exit(3); }
  console.log(JSON.stringify(rows, null, 2));
  process.exit(0);
});
