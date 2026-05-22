<?php

include '../db.php';

$name = $_POST['candidate_name'];
$usn = $_POST['usn'];
$department = $_POST['department'];
$position = $_POST['position'];

$sql = "INSERT INTO candidates
(candidate_name, usn, department, position)

VALUES
('$name','$usn','$department','$position')";

mysqli_query($conn,$sql);

echo "Candidate Added";

?>