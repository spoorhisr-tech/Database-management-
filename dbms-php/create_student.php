<?php

include '../db.php';

$name = $_POST['student_name'];
$usn = $_POST['usn'];
$email = $_POST['email'];
$department = $_POST['department'];
$semester = $_POST['semester'];

$sql = "INSERT INTO students
(student_name, usn, email,
department, semester)

VALUES
('$name','$usn','$email',
'$department','$semester')";

if(mysqli_query($conn,$sql))
{
echo "Student Added";
}
else
{
echo "Error";
}

?>
