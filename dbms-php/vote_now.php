<?php

include '../db.php';

$student_id = $_POST['student_id'];
$candidate_id = $_POST['candidate_id'];

$sql = "INSERT INTO votes
(student_id, candidate_id)

VALUES
('$student_id','$candidate_id')";

mysqli_query($conn,$sql);

mysqli_query($conn,
"UPDATE candidates
SET votes = votes + 1
WHERE candidate_id='$candidate_id'");

echo "Vote Submitted";

?>