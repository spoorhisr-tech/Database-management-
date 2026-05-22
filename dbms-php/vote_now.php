<?php
// vote_now.php - handle voting action (POST)
// Expected JSON body: { "student_id": "2026001", "candidate_id": 1, "token": "optional-token" }
require_once __DIR__ . '/db.php';

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { exit; }

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_out(["error" => "Method not allowed"], 405);
}

$data = get_json_body();
$student_id = $data['student_id'] ?? '';
$candidate_id = isset($data['candidate_id']) ? (int)$data['candidate_id'] : 0;
$token = $data['token'] ?? null;

if (!$student_id || !$candidate_id) {
    json_out(["error" => "Missing required fields: student_id, candidate_id"], 400);
}

try {
    $pdo = get_db();

    // Check student exists
    $stmt = $pdo->prepare('SELECT * FROM Students WHERE student_id = ?');
    $stmt->execute([$student_id]);
    $student = $stmt->fetch();
    if (!$student) {
        json_out(["error" => "Student not found"], 404);
    }

    // Optional: verify token if provided (keeps parity with Node.js tokens table)
    if ($token) {
        $tstmt = $pdo->prepare('SELECT * FROM Tokens WHERE student_id = ? AND token = ?');
        $tstmt->execute([$student_id, $token]);
        if (!$tstmt->fetch()) {
            json_out(["error" => "Invalid voting token"], 401);
        }
    }

    // Check if already voted
    if ($student['has_voted']) {
        json_out(["error" => "You have already voted"], 400);
    }

    // Begin transaction: update student, insert vote, increment candidate count, log activity
    $pdo->beginTransaction();

    // Mark student as voted
    $ustmt = $pdo->prepare('UPDATE Students SET has_voted = 1 WHERE student_id = ?');
    $ustmt->execute([$student_id]);

    // Insert into Votes table (store token or empty string if none)
    $vstmt = $pdo->prepare('INSERT INTO Votes (token, candidate_id) VALUES (?, ?)');
    $vstmt->execute([$token ?? '', $candidate_id]);

    // Increase candidate vote count
    $cstmt = $pdo->prepare('UPDATE Candidates SET vote_count = vote_count + 1 WHERE candidate_id = ?');
    $cstmt->execute([$candidate_id]);

    // Insert activity log
    $logStmt = $pdo->prepare('INSERT INTO Logs (student_id, action, details) VALUES (?, ?, ?)');
    $logStmt->execute([$student_id, 'VOTE_CAST', "Voted for candidate {$candidate_id}"]);

    $pdo->commit();

    json_out(["message" => "Vote cast successfully"]);
} catch (Exception $e) {
    if ($pdo && $pdo->inTransaction()) $pdo->rollBack();
    json_out(["error" => "Voting failed: " . $e->getMessage()], 500);
}

?>