<?php

include '../db.php';

$student_id = $_POST['student_id'];
$activity = $_POST['activity'];

$sql = "INSERT INTO activity_logs
(student_id, activity)

VALUES
('$student_id','$activity')";

mysqli_query($conn,$sql);

echo "Activity Logged";

?>