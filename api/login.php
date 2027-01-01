<?php
// api/login.php - Member login using Full Name and Password

declare(strict_types=1);
require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed.'], 405);
}

$input = json_decode(file_get_contents('php://input'), true) ?? $_POST;
$fullName = trim((string)($input['full_name'] ?? ''));
$password = (string)($input['password'] ?? '');

if ($fullName === '' || $password === '') {
    jsonResponse(['success' => false, 'message' => 'Full Name and Password are required.'], 422);
}

$pdo = getDB();
$stmt = $pdo->prepare("
    SELECT reg_number, full_name, password_hash, status
    FROM members
    WHERE LOWER(full_name) = LOWER(?)
    ORDER BY id DESC
    LIMIT 1
");
$stmt->execute([$fullName]);
$member = $stmt->fetch();

if (!$member || empty($member['password_hash']) || !password_verify($password, $member['password_hash'])) {
    jsonResponse(['success' => false, 'message' => 'Invalid Full Name or Password.'], 401);
}

jsonResponse([
    'success' => true,
    'member'  => [
        'reg_number' => $member['reg_number'],
        'full_name'  => $member['full_name'],
        'status'     => $member['status'],
    ],
]);
