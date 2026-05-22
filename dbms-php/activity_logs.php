<?php
// activity_logs.php - returns activity logs (admin only)
// Place this file alongside db.php in your XAMPP htdocs folder
require_once __DIR__ . '/db.php';

// Allow cross-origin requests for development (optional)
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-Admin-Token');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { exit; }

// Require admin token
require_admin();

try {
    $pdo = get_db();
    // Fetch all logs ordered by timestamp DESC (most recent first)
    $stmt = $pdo->query('SELECT * FROM Logs ORDER BY timestamp DESC');
    $rows = $stmt->fetchAll();
    json_out($rows);
} catch (Exception $e) {
    json_out(["error" => "Failed to fetch logs: " . $e->getMessage()], 500);
}

?>