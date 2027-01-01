<?php
// api/admin.php - Password-protected Admin Dashboard API

declare(strict_types=1);
session_start();
require_once __DIR__ . '/db.php';

$action = $_GET['action'] ?? '';

function requireAuth(): void {
    if (empty($_SESSION['admin_id'])) {
        jsonResponse(['success' => false, 'message' => 'Unauthorized. Please log in.'], 401);
    }
}

if ($action === 'login' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true) ?? $_POST;
    $username = trim((string)($input['username'] ?? ''));
    $password = (string)($input['password'] ?? '');

    $pdo = getDB();
    $stmt = $pdo->prepare("SELECT id, username, password_hash, full_name FROM admins WHERE username = ? LIMIT 1");
    $stmt->execute([$username]);
    $admin = $stmt->fetch();

    if (!$admin || !password_verify($password, $admin['password_hash'])) {
        jsonResponse(['success' => false, 'message' => 'Invalid username or password.'], 401);
    }

    session_regenerate_id(true);
    $_SESSION['admin_id'] = $admin['id'];
    $_SESSION['admin_name'] = $admin['full_name'];

    jsonResponse([
        'success' => true,
        'admin'   => ['username' => $admin['username'], 'full_name' => $admin['full_name']],
    ]);
}

if ($action === 'logout') {
    session_destroy();
    jsonResponse(['success' => true, 'message' => 'Logged out.']);
}

if ($action === 'check') {
    if (empty($_SESSION['admin_id'])) {
        jsonResponse(['authenticated' => false]);
    }
    jsonResponse([
        'authenticated' => true,
        'admin'         => ['full_name' => $_SESSION['admin_name'] ?? 'Admin'],
    ]);
}

// All actions below require authentication
requireAuth();
$pdo = getDB();

if ($action === 'list') {
    $q = trim((string)($_GET['q'] ?? ''));
    $status = trim((string)($_GET['status'] ?? ''));

    $sql = "SELECT * FROM members WHERE 1=1";
    $params = [];

    if ($q !== '') {
        $sql .= " AND (full_name LIKE ? OR reg_number LIKE ?)";
        $params[] = "%$q%";
        $params[] = "%$q%";
    }

    if (in_array($status, ['Pending', 'Approved', 'Rejected'], true)) {
        $sql .= " AND status = ?";
        $params[] = $status;
    }

    $sql .= " ORDER BY id DESC";
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $members = $stmt->fetchAll();

    // Summary stats
    $statsStmt = $pdo->query("
        SELECT
            COUNT(*) as total,
            SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) as pending,
            SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) as approved,
            SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END) as rejected
        FROM members
    ");
    $stats = $statsStmt->fetch();

    jsonResponse([
        'success' => true,
        'members' => $members,
        'stats'   => $stats,
    ]);
}

if ($action === 'update_status' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true) ?? $_POST;
    $id = (int)($input['id'] ?? 0);
    $status = (string)($input['status'] ?? '');
    $notes = trim((string)($input['admin_notes'] ?? ''));

    if ($id <= 0 || !in_array($status, ['Pending', 'Approved', 'Rejected'], true)) {
        jsonResponse(['success' => false, 'message' => 'Invalid member ID or status.'], 422);
    }

    $stmt = $pdo->prepare("UPDATE members SET status = ?, admin_notes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?");
    $stmt->execute([$status, $notes, $id]);

    jsonResponse(['success' => true, 'message' => "Application status updated to $status."]);
}

if ($action === 'delete' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true) ?? $_POST;
    $id = (int)($input['id'] ?? 0);

    if ($id <= 0) {
        jsonResponse(['success' => false, 'message' => 'Invalid member ID.'], 422);
    }

    $stmt = $pdo->prepare("SELECT photo_path, video_path FROM members WHERE id = ?");
    $stmt->execute([$id]);
    $member = $stmt->fetch();

    if ($member) {
        if (!empty($member['photo_path']) && file_exists(__DIR__ . '/../' . $member['photo_path'])) {
            @unlink(__DIR__ . '/../' . $member['photo_path']);
        }
        if (!empty($member['video_path']) && file_exists(__DIR__ . '/../' . $member['video_path'])) {
            @unlink(__DIR__ . '/../' . $member['video_path']);
        }
        $del = $pdo->prepare("DELETE FROM members WHERE id = ?");
        $del->execute([$id]);
    }

    jsonResponse(['success' => true, 'message' => 'Member record deleted.']);
}

if ($action === 'export_csv') {
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="kano_diaspora_members_' . date('Y-m-d') . '.csv"');

    $out = fopen('php://output', 'w');
    fputcsv($out, [
        'Reg Number', 'Full Name', 'Host Address', 'Nigeria Address',
        'Host Guarantor 1', 'Host Guarantor 2', 'Nigeria Guarantor 1', 'Nigeria Guarantor 2',
        'Nigerian Phone', 'Foreign Phone', 'Status', 'Registered At'
    ]);

    $stmt = $pdo->query("SELECT * FROM members ORDER BY id DESC");
    while ($row = $stmt->fetch()) {
        fputcsv($out, [
            $row['reg_number'],
            $row['full_name'],
            $row['host_address'],
            $row['nigeria_address'],
            $row['host_guarantor_1'],
            $row['host_guarantor_2'],
            $row['nigeria_guarantor_1'],
            $row['nigeria_guarantor_2'],
            $row['nigerian_phone'],
            $row['foreign_phone'],
            $row['status'],
            $row['created_at'],
        ]);
    }
    fclose($out);
    exit;
}

jsonResponse(['success' => false, 'message' => 'Unknown action.'], 400);
