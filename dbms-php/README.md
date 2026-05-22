DBMS PHP Conversion (XAMPP)
===========================

This folder contains simple, beginner-friendly PHP endpoints converted from the Node.js backend for the Online Voting System. Place this folder under your XAMPP `htdocs` directory (e.g., `C:\xampp\htdocs\dbms-php`) and follow the steps below.

Files provided
--------------
- `db.php` - PDO MySQL connection, helpers (`json_out`, `get_json_body`, `require_admin`).
- `activity_logs.php` - GET admin-only endpoint to fetch activity logs (`/activity_logs.php`).
- `candidates.php` - GET to list candidates, POST (admin) to add a candidate.
- `vote_now.php` - POST endpoint to cast a vote.

Folder structure (example)
--------------------------
C:\xampp\htdocs\dbms-php\
- db.php
- activity_logs.php
- candidates.php
- vote_now.php
- README.md

MySQL schema (run once)
------------------------
Run these SQL commands using the MySQL CLI (`C:\xampp\mysql\bin\mysql.exe -u root`) or MySQL Workbench.

CREATE DATABASE IF NOT EXISTS `election`;
USE `election`;

CREATE TABLE IF NOT EXISTS `Settings` (
  `key` VARCHAR(255) PRIMARY KEY,
  `value` VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS `Students` (
  student_id VARCHAR(255) PRIMARY KEY,
  name VARCHAR(255),
  department VARCHAR(255),
  password VARCHAR(255),
  has_voted BOOLEAN DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS `Candidates` (
  candidate_id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255),
  post VARCHAR(255),
  department VARCHAR(255),
  description TEXT,
  vote_count INT DEFAULT 0
);

CREATE TABLE IF NOT EXISTS `Tokens` (
  student_id VARCHAR(255) PRIMARY KEY,
  token VARCHAR(255) UNIQUE
);

CREATE TABLE IF NOT EXISTS `Votes` (
  vote_id INT AUTO_INCREMENT PRIMARY KEY,
  token VARCHAR(255),
  candidate_id INT,
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS `Logs` (
  log_id INT AUTO_INCREMENT PRIMARY KEY,
  student_id VARCHAR(255),
  action VARCHAR(255),
  details TEXT,
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

Quick XAMPP setup
-----------------
1. Start XAMPP Control Panel and start **MySQL** (Apache optional).
2. Copy this folder to `C:\xampp\htdocs\dbms-php`.
3. Create the `election` database using the SQL above (or let your Node server create it if you used that earlier).
4. In a browser, test endpoints:
   - GET http://localhost/dbms-php/candidates.php
   - GET http://localhost/dbms-php/activity_logs.php (requires header `X-Admin-Token: pass123`)
   - POST http://localhost/dbms-php/vote_now.php with JSON body `{ "student_id":"2026001", "candidate_id":1, "token":"<token>" }`

Admin token
-----------
- Default admin token is `pass123`. You can change it by setting the `ADMIN_TOKEN` environment variable in PHP/Apache configuration or editing `db.php`.

Notes for viva / seminar
------------------------
- The PHP code uses PDO with prepared statements to avoid SQL injection.
- `activity_logs.php` queries the `Logs` table ordered by timestamp desc, matching the Node.js behaviour.
- `vote_now.php` executes a transaction: mark student as `has_voted`, insert a `Votes` record, increment the candidate `vote_count`, and add a record in `Logs`.
- Keep the design simple for explanation: each file has a single responsibility and clear comments.

If you want, I can copy these files to a specific path under `htdocs` for you, or add a simple HTML admin page to call the PHP endpoints.
