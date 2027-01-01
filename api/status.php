<?php
// api/status.php - Check registration status and retrieve Diaspora ID Card data

declare(strict_types=1);
require_once __DIR__ . '/db.php';

$regNumber = strtoupper(trim((string)($_GET['reg_number'] ?? '')));

if ($regNumber === '') {
    jsonResponse(['success' => false, 'message' => 'Please enter a Registration Number (e.g., KANO-DIASPORA-000001).'], 400);
}

$pdo = getDB();
$stmt = $pdo->prepare("
    SELECT reg_number, full_name, host_address, nigerian_phone, foreign_phone,
           photo_path, status, admin_notes, created_at, updated_at
    FROM members
    WHERE reg_number = ?
    LIMIT 1
");
$stmt->execute([$regNumber]);
$member = $stmt->fetch();

if (!$member) {
    jsonResponse(['success' => false, 'message' => 'No registration found with that number.'], 404);
}

jsonResponse([
    'success'           => true,
    'member'            => $member,
    'official_phone'    => OFFICIAL_PHONE,
    'official_whatsapp' => OFFICIAL_WHATSAPP,
]);
