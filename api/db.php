<?php
// api/db.php - Database connection and schema initialization (SQLite via PDO)

declare(strict_types=1);

define('DB_PATH', __DIR__ . '/../data/kano_diaspora.sqlite');
define('UPLOAD_PHOTO_DIR', __DIR__ . '/../uploads/photos/');
define('UPLOAD_VIDEO_DIR', __DIR__ . '/../uploads/videos/');

// Official Office Contact Details
define('OFFICIAL_PHONE', '+234 803 000 0000');
define('OFFICIAL_WHATSAPP', '+234 803 000 0000');
define('OFFICIAL_EMAIL', 'info@kanodiaspora.gov.ng');

function ensureDirectories(): void {
    $dirs = [dirname(DB_PATH), UPLOAD_PHOTO_DIR, UPLOAD_VIDEO_DIR];
    foreach ($dirs as $dir) {
        if (!is_dir($dir)) {
            mkdir($dir, 0755, true);
        }
    }
}

function getDB(): PDO {
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }

    ensureDirectories();

    $pdo = new PDO('sqlite:' . DB_PATH, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);

    // Enable WAL mode for better concurrency
    $pdo->exec('PRAGMA journal_mode = WAL;');
    $pdo->exec('PRAGMA foreign_keys = ON;');

    initSchema($pdo);
    return $pdo;
}

function initSchema(PDO $pdo): void {
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS members (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            reg_number TEXT UNIQUE NOT NULL,
            full_name TEXT NOT NULL,
            host_address TEXT NOT NULL,
            nigeria_address TEXT NOT NULL,
            host_guarantor_1 TEXT NOT NULL,
            host_guarantor_2 TEXT NOT NULL,
            nigeria_guarantor_1 TEXT NOT NULL,
            nigeria_guarantor_2 TEXT NOT NULL,
            nigerian_phone TEXT NOT NULL,
            foreign_phone TEXT NOT NULL,
            photo_path TEXT NOT NULL,
            video_path TEXT DEFAULT NULL,
            password_hash TEXT DEFAULT NULL,
            consent_accepted INTEGER NOT NULL DEFAULT 1,
            status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Approved', 'Rejected')),
            admin_notes TEXT DEFAULT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS admins (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            full_name TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
    ");

    // Seed default admin if none exists
    $stmt = $pdo->query("SELECT COUNT(*) FROM admins");
    if ((int)$stmt->fetchColumn() === 0) {
        $hash = password_hash('KanoDiaspora@2026', PASSWORD_DEFAULT);
        $insert = $pdo->prepare("INSERT INTO admins (username, password_hash, full_name) VALUES (?, ?, ?)");
        $insert->execute(['admin', $hash, 'Focal Point Officer']);
    }
}

function jsonResponse(array $data, int $statusCode = 200): void {
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}
