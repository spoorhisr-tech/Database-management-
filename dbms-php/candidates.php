<?php
// candidates.php - list candidates (GET) and add candidate (POST, admin)
require_once __DIR__ . '/db.php';

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-Admin-Token');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { exit; }

$method = $_SERVER['REQUEST_METHOD'];
try {
    $pdo = get_db();

    if ($method === 'GET') {
        // Return all candidates
        $stmt = $pdo->query('SELECT * FROM Candidates ORDER BY candidate_id');
        $rows = $stmt->fetchAll();
        json_out($rows);
    }

    if ($method === 'POST') {
        // Admin-only: add a candidate
        require_admin();
        $data = get_json_body();
        $name = $data['name'] ?? '';
        $post = $data['post'] ?? '';
        $department = $data['department'] ?? '';
        $description = $data['description'] ?? '';

        if (!$name || !$post) {
            json_out(["error" => "Missing required fields: name, post"], 400);
        }

        $stmt = $pdo->prepare('INSERT INTO Candidates (name, post, department, description) VALUES (?, ?, ?, ?)');
        $stmt->execute([$name, $post, $department, $description]);
        $id = $pdo->lastInsertId();
        json_out(["message" => "Candidate added successfully", "candidate_id" => (int)$id]);
    }

    // If other methods
    json_out(["error" => "Method not allowed"], 405);
} catch (Exception $e) {
    json_out(["error" => "Database error: " . $e->getMessage()], 500);
}

?>