const http = require('http');
const mysql = require('mysql2/promise');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const DB_HOST = process.env.MYSQL_HOST || '127.0.0.1';
const DB_PORT = Number(process.env.MYSQL_PORT || 3306);
const DB_USER = process.env.MYSQL_USER || 'root';
const DB_PASSWORD = process.env.MYSQL_PASSWORD || '';
const DB_NAME = process.env.MYSQL_DATABASE || 'election';

let dbReady = false;
let useSqlite = false;
let sqliteDb = null;

// Allow forcing SQLite to avoid noisy MySQL connection errors in environments without MySQL.
// Set environment var USE_SQLITE=1 or FORCE_SQLITE=1 to enable.
const forceSqlite = Boolean(process.env.USE_SQLITE === '1' || process.env.FORCE_SQLITE === '1');

// Initialize MySQL Connection Pool
const pool = mysql.createPool({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

async function initDB() {
    try {
        if (forceSqlite) {
            // Skip MySQL and initialize SQLite directly
            await initSqlite();
            return;
        }
        // Connect to MySQL server without DB first to create the database if it doesn't exist
        const connection = await mysql.createConnection({
            host: DB_HOST,
            port: DB_PORT,
            user: DB_USER,
            password: DB_PASSWORD
        });
        await connection.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\``);
        await connection.query(`USE \`${DB_NAME}\``);
        
        await connection.query(`
            CREATE TABLE IF NOT EXISTS Settings (
                \`key\` VARCHAR(255) PRIMARY KEY,
                value VARCHAR(255)
            )
        `);
        await connection.query(`
            CREATE TABLE IF NOT EXISTS Students (
                student_id VARCHAR(255) PRIMARY KEY,
                name VARCHAR(255),
                department VARCHAR(255),
                password VARCHAR(255),
                has_voted BOOLEAN DEFAULT FALSE
            )
        `);
        await connection.query(`
            CREATE TABLE IF NOT EXISTS Candidates (
                candidate_id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(255),
                post VARCHAR(255),
                department VARCHAR(255),
                description TEXT,
                vote_count INT DEFAULT 0
            )
        `);
        await connection.query(`
            CREATE TABLE IF NOT EXISTS Tokens (
                student_id VARCHAR(255) PRIMARY KEY,
                token VARCHAR(255) UNIQUE,
                FOREIGN KEY (student_id) REFERENCES Students(student_id)
            )
        `);
        await connection.query(`
            CREATE TABLE IF NOT EXISTS Votes (
                vote_id INT AUTO_INCREMENT PRIMARY KEY,
                token VARCHAR(255),
                candidate_id INT,
                timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        await connection.query(`
            CREATE TABLE IF NOT EXISTS Logs (
                log_id INT AUTO_INCREMENT PRIMARY KEY,
                student_id VARCHAR(255),
                action VARCHAR(255),
                details TEXT,
                timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Ensure default settings exist
        await connection.query("INSERT IGNORE INTO Settings (\`key\`, value) VALUES ('election_phase', 'pre')");
        await connection.query("INSERT IGNORE INTO Settings (\`key\`, value) VALUES ('start_time', '')");
        await connection.query("INSERT IGNORE INTO Settings (\`key\`, value) VALUES ('end_time', '')");

        // Ensure default admin exists
        const adminHash = crypto.createHash('sha256').update('admin123').digest('hex');
        await connection.query(`INSERT IGNORE INTO Students (student_id, name, department, password) VALUES ('admin', 'System Admin', 'Administration', '${adminHash}')`);

        await connection.end();
        dbReady = true;
        console.log("MySQL Database Initialized!");
    } catch (e) {
        console.error("MySQL Initialization Error:", e.message);
        console.log(`Check MySQL is running and that MYSQL_HOST=${DB_HOST}, MYSQL_PORT=${DB_PORT}, MYSQL_USER=${DB_USER}, and MYSQL_DATABASE=${DB_NAME} are correct.`);
        // Fall back to SQLite for local development
        try {
            await initSqlite();
        } catch (err) {
            console.error('SQLite fallback failed:', err && err.message ? err.message : err);
        }
    }
}

// Extracted SQLite initializer so it can be used directly when MySQL is not desired.
async function initSqlite() {
    useSqlite = true;
    const dbDir = path.join(__dirname, 'data');
    if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });
    const sqliteFile = path.join(dbDir, 'election.sqlite');
    sqliteDb = new sqlite3.Database(sqliteFile);

    const run = (sql, params=[]) => new Promise((res, rej) => {
        sqliteDb.run(sql, params, function(err) { if (err) rej(err); else res(this); });
    });

    const all = (sql, params=[]) => new Promise((res, rej) => {
        sqliteDb.all(sql, params, (err, rows) => { if (err) rej(err); else res(rows); });
    });

    // Create tables in SQLite (compatible-ish schema)
    await run(`CREATE TABLE IF NOT EXISTS Settings (
        key TEXT PRIMARY KEY,
        value TEXT
    )`);
    await run(`CREATE TABLE IF NOT EXISTS Students (
        student_id TEXT PRIMARY KEY,
        name TEXT,
        department TEXT,
        password TEXT,
        has_voted INTEGER DEFAULT 0
    )`);
    await run(`CREATE TABLE IF NOT EXISTS Candidates (
        candidate_id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        post TEXT,
        department TEXT,
        description TEXT,
        vote_count INTEGER DEFAULT 0
    )`);
    await run(`CREATE TABLE IF NOT EXISTS Tokens (
        student_id TEXT PRIMARY KEY,
        token TEXT UNIQUE
    )`);
    await run(`CREATE TABLE IF NOT EXISTS Votes (
        vote_id INTEGER PRIMARY KEY AUTOINCREMENT,
        token TEXT,
        candidate_id INTEGER,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);
    await run(`CREATE TABLE IF NOT EXISTS Logs (
        log_id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id TEXT,
        action TEXT,
        details TEXT,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Ensure defaults
    await run("INSERT OR IGNORE INTO Settings (key, value) VALUES ('election_phase', 'pre')");
    await run("INSERT OR IGNORE INTO Settings (key, value) VALUES ('start_time', '')");
    await run("INSERT OR IGNORE INTO Settings (key, value) VALUES ('end_time', '')");

    const adminHash = crypto.createHash('sha256').update('admin123').digest('hex');
    await run("INSERT OR IGNORE INTO Students (student_id, name, department, password) VALUES ('admin', 'System Admin', 'Administration', ?)", [adminHash]);

    dbReady = true;
    console.log('SQLite initialized at', sqliteFile);
}

// Start initialization according to env
initDB();
// DB helper functions that work with MySQL pool or SQLite fallback
const sqliteAll = (sql, params=[]) => new Promise((res, rej) => sqliteDb.all(sql, params, (err, rows) => err ? rej(err) : res(rows)));
const sqliteRun = (sql, params=[]) => new Promise((res, rej) => sqliteDb.run(sql, params, function(err){ if (err) rej(err); else res({ lastID: this.lastID, changes: this.changes }); }));

async function query(sql, params=[]) {
    if (!useSqlite) {
        const [rows] = await pool.query(sql, params);
        return rows;
    }
    return await sqliteAll(sql, params);
}

async function exec(sql, params=[]) {
    if (!useSqlite) {
        const [result] = await pool.query(sql, params);
        return result;
    }
    return await sqliteRun(sql, params);
}

const ensureDbReady = (res) => {
    if (!dbReady) {
        sendJson(res, 503, { error: "Database is not available. Start MySQL or fix the MYSQL_* environment variables." });
        return false;
    }
    return true;
};

async function logAction(student_id, action, details) {
    try {
        await exec("INSERT INTO Logs (student_id, action, details) VALUES (?, ?, ?)", [student_id, action, details]);
    } catch (e) { console.error("Logging error", e); }
}

const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'pass123';

function requireAdmin(req, body) {
    const token = req.headers['x-admin-token'] || (body && body.admin_token);
    return token === ADMIN_TOKEN;
}

const parseBody = (req) => {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', chunk => { body += chunk.toString(); });
        req.on('end', () => {
            if (!body) return resolve({});
            try { resolve(JSON.parse(body)); }
            catch (e) { reject(e); }
        });
    });
};

const sendJson = (res, status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
};

const server = http.createServer(async (req, res) => {
    // CORS configuration
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-admin-token');

    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
    }

    const url = req.url.split('?')[0];

    // API Routes
    if (url.startsWith('/api/')) {
        if (req.method === 'POST' && url === '/api/login') {
            try {
                if (!ensureDbReady(res)) return;
                const body = await parseBody(req);
                const { student_id, password } = body;
                
                const studentRows = await query("SELECT * FROM Students WHERE student_id = ?", [student_id]);
                if (studentRows.length === 0) {
                    logAction(student_id, "LOGIN_FAILED", "Invalid credentials");
                    return sendJson(res, 401, { error: "Invalid ID or password" });
                }
                const student = studentRows[0];
                
                const hashedPassword = crypto.createHash('sha256').update(password).digest('hex');
                let isMatch = (hashedPassword === student.password);
                
                if (!isMatch && password !== student.password) {
                    logAction(student_id, "LOGIN_FAILED", "Invalid credentials");
                    return sendJson(res, 401, { error: "Invalid ID or password" });
                }
                
                const tokenRows = await query("SELECT token FROM Tokens WHERE student_id = ?", [student_id]);
                let token;
                if (tokenRows.length > 0) {
                    token = tokenRows[0].token;
                } else {
                    token = crypto.randomBytes(8).toString('hex');
                    await exec("INSERT INTO Tokens (student_id, token) VALUES (?, ?)", [student_id, token]);
                }
                
                student.token = token;
                logAction(student_id, "LOGIN_SUCCESS", "User logged in");
                sendJson(res, 200, student);
            } catch (e) { sendJson(res, 500, { error: "Database error or Invalid JSON" }); }
            return;
        }

        if (req.method === 'GET' && url === '/api/settings') {
            try {
                if (!ensureDbReady(res)) return;
                const rows = await query("SELECT * FROM Settings");
                const settings = {};
                rows.forEach(r => settings[r.key] = r.value);
                sendJson(res, 200, settings);
            } catch (e) { sendJson(res, 500, { error: e.message }); }
            return;
        }

        if (req.method === 'GET' && url === '/api/candidates') {
            try {
                if (!ensureDbReady(res)) return;
                const rows = await query("SELECT * FROM Candidates");
                sendJson(res, 200, rows);
            } catch (e) { sendJson(res, 500, { error: e.message }); }
            return;
        }

        if (req.method === 'POST' && url === '/api/vote') {
            try {
                if (!ensureDbReady(res)) return;
                const body = await parseBody(req);
                const { student_id, candidate_id, token } = body;
                
                const settingsRows = await query("SELECT value FROM Settings WHERE \`key\` = 'election_phase'");
                if (settingsRows.length === 0 || settingsRows[0].value !== 'ongoing') {
                    return sendJson(res, 400, { error: "Election is not currently active" });
                }
                
                const tokenRows = await query("SELECT * FROM Tokens WHERE student_id = ? AND token = ?", [student_id, token]);
                if (tokenRows.length === 0) return sendJson(res, 401, { error: "Invalid voting token" });
                
                const studentRows = await query("SELECT has_voted FROM Students WHERE student_id = ?", [student_id]);
                if (studentRows.length === 0) return sendJson(res, 404, { error: "Student not found" });
                if (studentRows[0].has_voted) return sendJson(res, 400, { error: "You have already voted" });

                if (!useSqlite) {
                    const conn = await pool.getConnection();
                    await conn.beginTransaction();
                    try {
                        await conn.query("UPDATE Students SET has_voted = 1 WHERE student_id = ?", [student_id]);
                        await conn.query("INSERT INTO Votes (token, candidate_id) VALUES (?, ?)", [token, candidate_id]);
                        await conn.query("UPDATE Candidates SET vote_count = vote_count + 1 WHERE candidate_id = ?", [candidate_id]);
                        await conn.commit();
                        logAction(student_id, "VOTE_CAST", `Voted for candidate ${candidate_id}`);
                        sendJson(res, 200, { message: "Vote cast successfully" });
                    } catch(e) {
                        await conn.rollback();
                        sendJson(res, 500, { error: "Voting failed" });
                    } finally {
                        conn.release();
                    }
                } else {
                    try {
                        await exec("UPDATE Students SET has_voted = 1 WHERE student_id = ?", [student_id]);
                        await exec("INSERT INTO Votes (token, candidate_id) VALUES (?, ?)", [token, candidate_id]);
                        await exec("UPDATE Candidates SET vote_count = vote_count + 1 WHERE candidate_id = ?", [candidate_id]);
                        await logAction(student_id, "VOTE_CAST", `Voted for candidate ${candidate_id}`);
                        sendJson(res, 200, { message: "Vote cast successfully" });
                    } catch (e) {
                        sendJson(res, 500, { error: "Voting failed" });
                    }
                }
            } catch (e) { sendJson(res, 400, { error: "Invalid JSON or DB error" }); }
            return;
        }

        if (req.method === 'POST' && url === '/api/admin/update-phase') {
            try {
                if (!ensureDbReady(res)) return;
                const body = await parseBody(req);
                if (!requireAdmin(req, body)) return sendJson(res, 403, { error: 'Admin auth required' });
                const { phase, start_time, end_time } = body;
                await exec("UPDATE Settings SET value = ? WHERE \`key\` = 'election_phase'", [phase || 'pre']);
                await exec("UPDATE Settings SET value = ? WHERE \`key\` = 'start_time'", [start_time || '']);
                await exec("UPDATE Settings SET value = ? WHERE \`key\` = 'end_time'", [end_time || '']);
                sendJson(res, 200, { message: "Settings updated" });
            } catch (e) { sendJson(res, 400, { error: "Error updating settings" }); }
            return;
        }

        if (req.method === 'GET' && url === '/api/admin/logs') {
            if (!requireAdmin(req, null)) return sendJson(res, 403, { error: 'Admin auth required' });
            try {
                if (!ensureDbReady(res)) return;
                const rows = await query("SELECT * FROM Logs ORDER BY timestamp DESC");
                sendJson(res, 200, rows);
            } catch (e) { sendJson(res, 500, { error: e.message }); }
            return;
        }

        if (req.method === 'GET' && url === '/api/admin/students') {
            if (!requireAdmin(req, null)) return sendJson(res, 403, { error: 'Admin auth required' });
            try {
                if (!ensureDbReady(res)) return;
                const rows = await query("SELECT student_id, name, department, has_voted FROM Students ORDER BY student_id");
                sendJson(res, 200, rows);
            } catch (e) { sendJson(res, 500, { error: e.message }); }
            return;
        }

        if (req.method === 'POST' && url === '/api/admin/register-student') {
            try {
                if (!ensureDbReady(res)) return;
                const body = await parseBody(req);
                if (!requireAdmin(req, body)) return sendJson(res, 403, { error: 'Admin auth required' });
                const { student_id, name, department, password } = body;
                const hashedPassword = crypto.createHash('sha256').update(password).digest('hex');
                try {
                    await exec("INSERT INTO Students (student_id, name, department, password) VALUES (?, ?, ?, ?)", 
                        [student_id, name, department, hashedPassword]);
                    sendJson(res, 200, { message: "Student registered successfully" });
                } catch (err) {
                    if (err.code === 'ER_DUP_ENTRY' || err.code === 'SQLITE_CONSTRAINT') return sendJson(res, 400, { error: "Student ID already exists" });
                    sendJson(res, 500, { error: "Database error" });
                }
            } catch (e) { sendJson(res, 400, { error: "Invalid JSON" }); }
            return;
        }

        if (req.method === 'POST' && url === '/api/admin/add-candidate') {
            try {
                if (!ensureDbReady(res)) return;
                const body = await parseBody(req);
                if (!requireAdmin(req, body)) return sendJson(res, 403, { error: 'Admin auth required' });
                const { name, post, department, description } = body;
                const result = await exec("INSERT INTO Candidates (name, post, department, description) VALUES (?, ?, ?, ?)",
                    [name, post, department, description]);
                const candidateId = (result && (result.insertId || result.lastID)) || null;
                sendJson(res, 200, { message: "Candidate added successfully", candidate_id: candidateId });
            } catch (e) { sendJson(res, 500, { error: "Database error" }); }
            return;
        }

        if (req.method === 'GET' && url === '/api/stats') {
            try {
                if (!ensureDbReady(res)) return;
                const votesRow = await query("SELECT COUNT(*) as total_votes FROM Votes");
                const studentsRow = await query("SELECT COUNT(*) as total_students FROM Students WHERE student_id NOT LIKE 'admin%'");
                sendJson(res, 200, {
                    total_votes: votesRow[0] ? votesRow[0].total_votes : 0,
                    total_students: studentsRow[0] ? studentsRow[0].total_students : 0
                });
            } catch (e) { sendJson(res, 500, { error: e.message }); }
            return;
        }

        if (req.method === 'GET' && url === '/api/results') {
            try {
                if (!ensureDbReady(res)) return;
                const rows = await query("SELECT * FROM Candidates ORDER BY vote_count DESC");
                sendJson(res, 200, rows);
            } catch (e) { sendJson(res, 500, { error: e.message }); }
            return;
        }

        if (req.method === 'GET' && url === '/api/analytics') {
            try {
                if (!ensureDbReady(res)) return;
                const postData = await query("SELECT post, SUM(vote_count) as total_votes FROM Candidates GROUP BY post");
                const departmentData = await query("SELECT department, SUM(vote_count) as count FROM Candidates GROUP BY department");
                sendJson(res, 200, {
                    postData: postData || [],
                    departmentData: departmentData || []
                });
            } catch (e) { sendJson(res, 500, { error: e.message }); }
            return;
        }

        // If no API route matches
        sendJson(res, 404, { error: "API Route not found" });
        return;
    }

    // Serve Static Files
    let filePath = path.join(__dirname, 'public', url === '/' ? 'index.html' : url);
    let extname = path.extname(filePath);
    let contentType = 'text/html';
    switch (extname) {
        case '.js': contentType = 'text/javascript'; break;
        case '.css': contentType = 'text/css'; break;
        case '.json': contentType = 'application/json'; break;
        case '.png': contentType = 'image/png'; break;
        case '.jpg': contentType = 'image/jpg'; break;
        case '.svg': contentType = 'image/svg+xml'; break;
    }

    fs.readFile(filePath, (err, content) => {
        if (err) {
            if (err.code === 'ENOENT') {
                res.writeHead(404, { 'Content-Type': 'text/plain' });
                res.end('404 Not Found');
            } else {
                res.writeHead(500, { 'Content-Type': 'text/plain' });
                res.end('500 Server Error');
            }
        } else {
            res.writeHead(200, { 'Content-Type': contentType });
            res.end(content, 'utf-8');
        }
    });
});

server.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});

server.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE') {
        console.error(`Failed to start server: port ${PORT} is already in use (EADDRINUSE).`);
        console.error('Resolve by stopping the process using that port or set a different PORT environment variable.');
    } else {
        console.error('Server error:', err);
    }
    process.exit(1);
});
