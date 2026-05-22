<?php

$conn=mysqli_connect(
"localhost",
"root",
"",
"dbms_project"
);

if($conn)
{
echo "Database Connected";
}
else
{
echo "Connection Failed";
}

?>