<?php
// api/register.php - Handles Diaspora Registration Form submission

declare(strict_types=1);
require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed.'], 405);
}

$requiredFields = [
    'full_name'           => 'Full Name',
    'host_address'        => 'Address in Host Country',
    'nigeria_address'     => 'Address in Nigeria',
    'host_guarantor_1'    => 'First Guarantor in Host Country',
    'host_guarantor_2'    => 'Second Guarantor in Host Country',
    'nigeria_guarantor_1' => 'First Guarantor in Nigeria',
    'nigeria_guarantor_2' => 'Second Guarantor in Nigeria',
    'nigerian_phone'      => 'Nigerian Phone Number',
    'foreign_phone'       => 'Foreign Phone Number',
];

$data = [];
foreach ($requiredFields as $key => $label) {
    $val = trim((string)($_POST[$key] ?? ''));
    if ($val === '') {
        jsonResponse(['success' => false, 'message' => "$label is required."], 422);
    }
    $data[$key] = $val;
}

if (empty($_POST['consent']) || $_POST['consent'] !== '1') {
    jsonResponse(['success' => false, 'message' => 'You must accept the Data Privacy and Consent agreement.'], 422);
}

$password = (string)($_POST['password'] ?? '');
if (strlen($password) < 6) {
    jsonResponse(['success' => false, 'message' => 'Password must be at least 6 characters.'], 422);
}
$passwordHash = password_hash($password, PASSWORD_DEFAULT);

ensureDirectories();

// Handle Photo Upload (required)
$photoPath = null;
if (!isset($_FILES['photo']) || $_FILES['photo']['error'] !== UPLOAD_ERR_OK) {
    jsonResponse(['success' => false, 'message' => 'Passport-size photograph is required.'], 422);
}

$photoFile = $_FILES['photo'];
if ($photoFile['size'] > 5 * 1024 * 1024) {
    jsonResponse(['success' => false, 'message' => 'Photograph must be under 5MB.'], 422);
}

$finfo = new finfo(FILEINFO_MIME_TYPE);
$photoMime = $finfo->file($photoFile['tmp_name']);
$allowedPhotoMimes = [
    'image/jpeg' => 'jpg',
    'image/png'  => 'png',
    'image/webp' => 'webp',
];
if (!isset($allowedPhotoMimes[$photoMime])) {
    jsonResponse(['success' => false, 'message' => 'Invalid photograph format. Use JPG, PNG, or WEBP.'], 422);
}

$photoFilename = 'photo_' . bin2hex(random_bytes(12)) . '.' . $allowedPhotoMimes[$photoMime];
if (!move_uploaded_file($photoFile['tmp_name'], UPLOAD_PHOTO_DIR . $photoFilename)) {
    jsonResponse(['success' => false, 'message' => 'Failed to save photograph.'], 500);
}
$photoPath = 'uploads/photos/' . $photoFilename;

// Handle Optional Video Upload
$videoPath = null;
if (isset($_FILES['video']) && $_FILES['video']['error'] !== UPLOAD_ERR_NO_FILE) {
    if ($_FILES['video']['error'] !== UPLOAD_ERR_OK) {
        @unlink(UPLOAD_PHOTO_DIR . $photoFilename);
        jsonResponse(['success' => false, 'message' => 'Video upload failed.'], 422);
    }

    $videoFile = $_FILES['video'];
    if ($videoFile['size'] > 30 * 1024 * 1024) {
        @unlink(UPLOAD_PHOTO_DIR . $photoFilename);
        jsonResponse(['success' => false, 'message' => 'Video must be under 30MB.'], 422);
    }

    $videoMime = $finfo->file($videoFile['tmp_name']);
    $allowedVideoMimes = [
        'video/mp4'       => 'mp4',
        'video/webm'      => 'webm',
        'video/quicktime' => 'mov',
        'video/x-matroska'=> 'mkv',
    ];
    if (!isset($allowedVideoMimes[$videoMime])) {
        @unlink(UPLOAD_PHOTO_DIR . $photoFilename);
        jsonResponse(['success' => false, 'message' => 'Invalid video format. Use MP4, WEBM, or MOV.'], 422);
    }

    $videoFilename = 'video_' . bin2hex(random_bytes(12)) . '.' . $allowedVideoMimes[$videoMime];
    if (!move_uploaded_file($videoFile['tmp_name'], UPLOAD_VIDEO_DIR . $videoFilename)) {
        @unlink(UPLOAD_PHOTO_DIR . $photoFilename);
        jsonResponse(['success' => false, 'message' => 'Failed to save video.'], 500);
    }
    $videoPath = 'uploads/videos/' . $videoFilename;
}

try {
    $pdo = getDB();
    $pdo->beginTransaction();

    $stmt = $pdo->prepare("
        INSERT INTO members (
            reg_number, full_name, host_address, nigeria_address,
            host_guarantor_1, host_guarantor_2, nigeria_guarantor_1, nigeria_guarantor_2,
            nigerian_phone, foreign_phone, photo_path, video_path, password_hash, consent_accepted, status
        ) VALUES (
            'TEMP', :full_name, :host_address, :nigeria_address,
            :host_guarantor_1, :host_guarantor_2, :nigeria_guarantor_1, :nigeria_guarantor_2,
            :nigerian_phone, :foreign_phone, :photo_path, :video_path, :password_hash, 1, 'Pending'
        )
    ");

    $stmt->execute([
        ':full_name'           => $data['full_name'],
        ':host_address'        => $data['host_address'],
        ':nigeria_address'     => $data['nigeria_address'],
        ':host_guarantor_1'    => $data['host_guarantor_1'],
        ':host_guarantor_2'    => $data['host_guarantor_2'],
        ':nigeria_guarantor_1' => $data['nigeria_guarantor_1'],
        ':nigeria_guarantor_2' => $data['nigeria_guarantor_2'],
        ':nigerian_phone'      => $data['nigerian_phone'],
        ':foreign_phone'       => $data['foreign_phone'],
        ':photo_path'          => $photoPath,
        ':video_path'          => $videoPath,
        ':password_hash'       => $passwordHash,
    ]);

    $id = (int)$pdo->lastInsertId();
    $regNumber = sprintf('KANO-DIASPORA-%06d', $id);

    $update = $pdo->prepare("UPDATE members SET reg_number = ? WHERE id = ?");
    $update->execute([$regNumber, $id]);

    $pdo->commit();

    jsonResponse([
        'success'           => true,
        'message'           => 'Registration submitted successfully.',
        'reg_number'        => $regNumber,
        'official_phone'    => OFFICIAL_PHONE,
        'official_whatsapp' => OFFICIAL_WHATSAPP,
        'status'            => 'Pending',
    ], 201);

} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    @unlink(UPLOAD_PHOTO_DIR . $photoFilename);
    if ($videoPath !== null && isset($videoFilename)) {
        @unlink(UPLOAD_VIDEO_DIR . $videoFilename);
    }
    jsonResponse(['success' => false, 'message' => 'Server error while saving registration.'], 500);
}
