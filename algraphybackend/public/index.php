<?php
/**
 * AlGraphy Studio — Front Controller (Entry Point)
 * 
 * TABLE OF CONTENTS:
 * 1. Initialization & Autoloading
 * 2. CORS & Security Headers
 * 3. Database & Shared Service Initialization
 * 4. Main Routing Logic
 * 5. Output Buffering Flush
 * 
 * @package AlGraphy
 */

declare(strict_types=1);
error_reporting(E_ALL);
ini_set('display_errors', '1');

// 1. Initialization & Autoloading
$rootPath = realpath(__DIR__ . '/../..');
$backendPath = realpath(__DIR__ . '/..');
$autoloadPaths = [$rootPath . '/vendor/autoload.php', $backendPath . '/vendor/autoload.php'];
$autoloadFound = false;
foreach ($autoloadPaths as $path) { if ($path && file_exists($path)) { require_once $path; $autoloadFound = true; break; } }

spl_autoload_register(function ($class) {
    $prefix = 'AlGraphy\\';
    $base_dir = __DIR__ . '/../src/';
    $len = strlen($prefix);
    if (strncmp($prefix, $class, $len) !== 0) return;
    $relative_class = substr($class, $len);
    $file = $base_dir . str_replace('\\', '/', $relative_class) . '.php';
    if (file_exists($file)) require $file;
});

// 2. Database & Shared Service Initialization
$config = require __DIR__ . '/../src/config.php';
$db = new AlGraphy\Database(
    $config['db_host'],
    $config['db_name'],
    $config['db_user'],
    $config['db_pass'],
    (int)$config['db_port']
);

if (getenv('VERCEL') === '1') {
    ini_set('display_errors', '0'); // Disable HTML errors on production to prevent JSON corruption
} else {
    ini_set('display_errors', '1');
}

// 3. CORS Allowlist & Security Headers (Before Session Handling)
$allowedOrigins = [
    'https://al-graphy-website-two.vercel.app',
    'http://localhost',
    'http://127.0.0.1',
];
$appOrigin = getenv('APP_ORIGIN');
if ($appOrigin !== false && trim($appOrigin) !== '') {
    $allowedOrigins[] = rtrim(trim($appOrigin), '/');
}

$requestOrigin = rtrim(trim($_SERVER['HTTP_ORIGIN'] ?? ''), '/');
if ($requestOrigin !== '' && in_array($requestOrigin, $allowedOrigins, true)) {
    header("Access-Control-Allow-Origin: $requestOrigin");
    header("Access-Control-Allow-Credentials: true");
    header("Vary: Origin");
}

header("Content-Type: application/json; charset=UTF-8");
header("X-Content-Type-Options: nosniff");
header("Cache-Control: no-store");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// 4. Persistent Session Configuration (Database-backed on Vercel, started lazily)
if (getenv('VERCEL') === '1') {
    session_set_save_handler(
        function ($savePath, $sessionName) use ($db) { return true; },
        function () { return true; },
        function ($id) use ($db) {
            try {
                $pdo = $db->connect();
                $stmt = $pdo->prepare("SELECT data FROM sessions WHERE id = ?");
                $stmt->execute([$id]);
                return $stmt->fetchColumn() ?: '';
            } catch (\Throwable $e) {
                error_log("Session read error: " . $e->getMessage());
                return '';
            }
        },
        function ($id, $data) use ($db) {
            try {
                $pdo = $db->connect();
                $stmt = $pdo->prepare("REPLACE INTO sessions (id, data, timestamp) VALUES (?, ?, ?)");
                return $stmt->execute([$id, $data, time()]);
            } catch (\Throwable $e) {
                error_log("Session write error: " . $e->getMessage());
                return false;
            }
        },
        function ($id) use ($db) {
            try {
                $pdo = $db->connect();
                $stmt = $pdo->prepare("DELETE FROM sessions WHERE id = ?");
                return $stmt->execute([$id]);
            } catch (\Throwable $e) {
                error_log("Session destroy error: " . $e->getMessage());
                return false;
            }
        },
        function ($maxLifetime) use ($db) {
            try {
                $pdo = $db->connect();
                $stmt = $pdo->prepare("DELETE FROM sessions WHERE timestamp < ?");
                return $stmt->execute([time() - $maxLifetime]);
            } catch (\Throwable $e) {
                error_log("Session GC error: " . $e->getMessage());
                return false;
            }
        }
    );
    session_set_cookie_params(['lifetime' => 86400, 'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'None']);
} else {
    session_set_cookie_params(['lifetime' => 3600, 'path' => '/algraphy/', 'secure' => false, 'httponly' => true, 'samesite' => 'Lax']);
}

ob_start();

use AlGraphy\Controllers\AuthController;
use AlGraphy\Controllers\ApiController;
use AlGraphy\Controllers\ClientAuthController;

// Resolve and canonicalize the request route (works on both Vercel /api/* and XAMPP /algraphy/.../api/*)
$rawPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$rawPath = rtrim($rawPath, '/') ?: '/';
if (preg_match('#(/api/.*)$#', $rawPath, $matches)) {
    $route = $matches[1];
} elseif (preg_match('#(/(?:login|logout|test-db))$#', $rawPath, $matches)) {
    $route = $matches[1];
} else {
    $route = $rawPath;
}

// Stateless public GET routes skip session_start() to avoid unnecessary DB session round-trips
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$statelessPublicGetRoutes = [
    '/api/site/hero',
    '/api/services/data',
    '/api/site/footer/data',
];
$isStatelessPublicGet = ($method === 'GET' && in_array($route, $statelessPublicGetRoutes, true));

if (!$isStatelessPublicGet && session_status() === PHP_SESSION_NONE) {
    session_start();
}

// 5. Main Routing Logic (Global error boundary)
try {
    switch ($route) {
        case '/test-db':
        case '/api/test-db':
            if (!isset($_SESSION['user_id'])) {
                http_response_code(401);
                echo json_encode(["status" => "error", "message" => "Unauthorized access."]);
                break;
            }
            $db->connect();
            echo json_encode(["status" => "success", "message" => "Database Connected!"]);
            break;

        // Client routes matched explicitly (never shadowed by /login)
        case '/api/client/login':
            $clientAuth = new ClientAuthController($db);
            $clientAuth->login();
            break;

        case '/api/client/signup':
            $clientAuth = new ClientAuthController($db);
            $clientAuth->signup();
            break;

        case '/api/client/profile/update':
            if (isset($_SESSION['user_id'])) {
                $api = new ApiController($db);
                $api->updateProfile();
            } else {
                $clientAuth = new ClientAuthController($db);
                $clientAuth->updateProfile();
            }
            break;

        case '/api/client/profile':
            if (isset($_SESSION['user_id'])) {
                $stmt = $db->connect()->prepare("SELECT Full_name as full_name, Email as email, Role as role, profile_pic FROM employees WHERE ID = ?");
                $stmt->execute([$_SESSION['user_id']]);
                $user = $stmt->fetch();

                if ($user) {
                    $pic = $user['profile_pic'];
                    $defaultAvatar = "https://res.cloudinary.com/virgvitp/image/upload/v1776688393/izxyozx3bjl3tmeoh4np.jpg";

                    if ($pic && (strpos($pic, 'http://') === 0 || strpos($pic, 'https://') === 0 || strpos($pic, 'res.cloudinary.com') !== false)) {
                        $fullImagePath = preg_replace('#^http://#i', 'https://', $pic);
                    } else {
                        $fullImagePath = $defaultAvatar;
                    }

                    echo json_encode([
                        "status" => "success",
                        "user" => [
                            "full_name" => $user['full_name'],
                            "email" => $user['email'],
                            "role" => $user['role'],
                            "profile_image" => $fullImagePath
                        ]
                    ]);
                } else {
                    http_response_code(404);
                    echo json_encode(["status" => "error", "message" => "Employee not found."]);
                }
            } else {
                $clientAuth = new ClientAuthController($db);
                $clientAuth->getProfile();
            }
            break;

        case '/login':
        case '/api/login':
            $auth = new AuthController($db);
            $auth->login();
            break;

        case '/logout':
        case '/api/logout':
            $auth = new AuthController($db);
            $auth->logout();
            break;

        case '/api/reports/financials':
            $api = new ApiController($db);
            $api->getFinancials();
            break;

        case '/api/site/hero/update':
            $api = new ApiController($db);
            $api->updateHero();
            break;

        case '/api/site/hero':
            $api = new ApiController($db);
            $api->getHero();
            break;

        case '/api/services/category/update':
            $api = new ApiController($db);
            $api->updateCategory();
            break;

        case '/api/services/category/add':
            $api = new ApiController($db);
            $api->addCategory();
            break;

        case '/api/services/category/delete':
            $api = new ApiController($db);
            $api->deleteCategory();
            break;

        case '/api/services/add':
            $api = new ApiController($db);
            $api->addService();
            break;

        case '/api/services/delete':
            $api = new ApiController($db);
            $api->deleteService();
            break;

        case '/api/services/update':
            $api = new ApiController($db);
            $api->updateService();
            break;

        case '/api/services/data':
            $api = new ApiController($db);
            $api->getServicesData();
            break;

        case '/api/projects/update':
            $api = new ApiController($db);
            $api->updateProject();
            break;

        case '/api/projects/delete':
            $api = new ApiController($db);
            $api->deleteProject();
            break;

        case '/api/projects/add':
            $api = new ApiController($db);
            $api->addProject();
            break;

        case '/api/projects/settings/update':
            $api = new ApiController($db);
            $api->updateProjectSettings();
            break;

        case '/api/projects/stats':
            $api = new ApiController($db);
            $api->getProjectStats();
            break;

        case '/api/projects/recent':
            $api = new ApiController($db);
            $api->getRecentProjects();
            break;

        case '/api/projects/data':
            $api = new ApiController($db);
            $api->getProjectsData();
            break;

        case '/api/clients/data':
            $api = new ApiController($db);
            $api->getClientsData();
            break;

        case '/api/clients/add':
            $api = new ApiController($db);
            $api->addClient();
            break;

        case '/api/clients/update':
            $api = new ApiController($db);
            $api->updateClient();
            break;

        case '/api/clients/delete':
            $api = new ApiController($db);
            $api->deleteClient();
            break;

        case '/api/employees/data':
            $api = new ApiController($db);
            $api->getEmployeesData();
            break;

        case '/api/employees/add':
            $api = new ApiController($db);
            $api->addEmployee();
            break;

        case '/api/employees/update':
            $api = new ApiController($db);
            $api->updateEmployee();
            break;

        case '/api/employees/delete':
            $api = new ApiController($db);
            $api->deleteEmployee();
            break;

        case '/api/leads/data':
            $api = new ApiController($db);
            $api->getLeads();
            break;

        case '/api/leads/status':
            $api = new ApiController($db);
            $api->updateLeadStatus();
            break;

        case '/api/leads/submit':
            $api = new ApiController($db);
            $api->submitLead();
            break;

        case '/api/stats/assignments/delete':
            $api = new ApiController($db);
            $api->deleteAssignments();
            break;

        case '/api/stats/assignments/get':
            $api = new ApiController($db);
            $api->getProjectAssignments();
            break;

        case '/api/stats/assign':
            $api = new ApiController($db);
            $api->logAssignment();
            break;

        case '/api/stats/master':
            $api = new ApiController($db);
            $api->getStatsMaster();
            break;

        case '/api/site/footer/data':
            $api = new ApiController($db);
            $api->getFooterData();
            break;

        case '/api/site/footer/add':
            $api = new ApiController($db);
            $api->addFooterLink();
            break;

        case '/api/site/footer/update':
            $api = new ApiController($db);
            $api->updateFooterLink();
            break;

        case '/api/site/footer/delete':
            $api = new ApiController($db);
            $api->deleteFooterLink();
            break;

        default:
            http_response_code(404);
            echo json_encode(["status" => "error", "message" => "Route not found."]);
            break;
    }
} catch (\Throwable $e) {
    error_log("Unhandled API Error: " . $e->getMessage() . " in " . $e->getFile() . ":" . $e->getLine());
    while (ob_get_level() > 0) {
        ob_end_clean();
    }
    if (!headers_sent()) {
        header("Content-Type: application/json; charset=UTF-8");
        header("X-Content-Type-Options: nosniff");
        header("Cache-Control: no-store");
        http_response_code(500);
    }
    echo json_encode(["status" => "error", "message" => "Internal Server Error"]);
    exit;
}

// 6. Output Buffering Flush
if (ob_get_level() > 0) {
    ob_end_flush();
}