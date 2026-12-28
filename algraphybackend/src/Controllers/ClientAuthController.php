<?php
declare(strict_types=1);

namespace AlGraphy\Controllers;

/**
 * AlGraphy Studio — Client Authentication Controller
 * 
 * TABLE OF CONTENTS:
 * 1. Namespace & Dependencies
 * 2. Class Definition & Property Promotion
 * 3. Database Schema Helpers (Auto-column generation)
 * 4. Auth Workflows (Login/Signup)
 * 5. Profile Management (Fetch/Update)
 * 6. Helper: Send JSON Response
 * 
 * @package AlGraphy\Controllers
 */

use AlGraphy\Database;
use AlGraphy\Traits\ValidationTrait;
use PDO;

class ClientAuthController extends BaseController
{
    use ValidationTrait;

    /**
     * 2. Constructor (Dependency Injection)
     */
    public function __construct(private Database $database) 
    {
        // Start session for state management
        if (session_status() === PHP_SESSION_NONE) {
            session_start();
        }
    }

    /**
     * 3. Login Workflow
     */
    public function login(): void 
    {
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            $this->sendJson(["status" => "error", "message" => "Method not allowed. Use POST."], 405);
        }

        $email = filter_var($_POST['email'] ?? '', FILTER_VALIDATE_EMAIL);
        $password = $_POST['password'] ?? '';

        if (!$email || empty($password)) {
            $this->sendJson(["status" => "error", "message" => "Valid email and password are required"], 400);
        }

        $stmt = $this->database->connect()->prepare("SELECT id, full_name, email, password_hash, profile_image FROM users WHERE email = ?");
        $stmt->execute([$email]);
        $user = $stmt->fetch();

        if ($user && password_verify($password, $user['password_hash'])) {
            session_regenerate_id(true);
            unset($_SESSION['user_id'], $_SESSION['user_name']);
            $_SESSION['client_id'] = $user['id'];
            $_SESSION['client_name'] = $user['full_name'];
            
            $token = bin2hex(random_bytes(32));

            $this->sendJson([
                "status" => "success",
                "message" => "Welcome back, " . $user['full_name'] . "!",
                "access_token" => $token
            ], 200);

        } else {
            $this->sendJson(["status" => "error", "message" => "Incorrect Email or Password."], 401);
        }
    }

    /**
     * 4. Signup Workflow
     */
    public function signup(): void 
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();

        $fullName = trim((string)($_POST['full_name'] ?? ''));
        $email = filter_var($_POST['email'] ?? '', FILTER_VALIDATE_EMAIL);
        $password = (string)($_POST['password'] ?? '');

        if ($fullName === '' || !$email || $password === '') {
            $this->errorResponse("All fields are required.", 400);
        }
        if (strlen($password) < 8) {
            $this->errorResponse("Password must be at least 8 characters.", 400);
        }

        // Check for duplicate emails
        $stmt = $this->database->connect()->prepare("SELECT id FROM users WHERE email = ?");
        $stmt->execute([$email]);
        if ($stmt->fetch()) {
            $this->sendJson(["status" => "error", "message" => "Email is already registered."], 409);
        }

        $hashedPassword = password_hash($password, PASSWORD_DEFAULT);
        $stmt = $this->database->connect()->prepare("INSERT INTO users (full_name, email, password_hash) VALUES (?, ?, ?)");
        
        try {
            if ($stmt->execute([$fullName, $email, $hashedPassword])) {
                $this->sendJson(["status" => "success", "message" => "Account created successfully."], 201);
            } else {
                $this->sendJson(["status" => "error", "message" => "Could not register user."], 500);
            }
        } catch (\PDOException $e) {
            $this->sendJson(["status" => "error", "message" => "Database error."], 500);
        }
    }

    /**
     * 5. Profile Management - Data Fetching
     */
    public function getProfile(): void 
    {
        if (!isset($_SESSION['client_id'])) {
            $this->sendJson(["status" => "error", "message" => "Unauthorized."], 401);
        }

        $clientId = $_SESSION['client_id'];
        $stmt = $this->database->connect()->prepare("SELECT full_name, email, profile_image FROM users WHERE id = ?");
        $stmt->execute([$clientId]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($user) {
            $imageUrl = $user['profile_image'] ?: 'Assets/image/default_avatar.png';
            
            $this->sendJson([
                "status" => "success",
                "user" => [
                    "full_name" => $user['full_name'],
                    "email" => $user['email'],
                    "profile_image" => $imageUrl
                ]
            ], 200);
        } else {
            $this->sendJson(["status" => "error", "message" => "User not found."], 404);
        }
    }

    /**
     * 5. Profile Management - Update Profile
     */
    public function updateProfile(): void 
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();

        if (!isset($_SESSION['client_id'])) {
            $this->errorResponse("Unauthorized.", 401);
        }

        $clientId = $_SESSION['client_id'];
        $fullName = trim((string)($_POST['full_name'] ?? ''));
        $email = filter_var($_POST['email'] ?? '', FILTER_VALIDATE_EMAIL);
        $newPassword = (string)($_POST['password'] ?? '');

        if ($fullName === '') {
            $this->errorResponse("Full name is required.", 400);
        }

        if (!$email) {
            $this->errorResponse("Please provide a valid email address.", 400);
        }

        if ($newPassword !== '' && strlen($newPassword) < 8) {
            $this->errorResponse("Password must be at least 8 characters.", 400);
        }

        // Secure File Upload Handling (MIME + max 5MB size check)
        $profilePicPath = null;
        if ($this->hasUploadedFile('profile_image')) {
            $validationError = $this->validateImageUpload($_FILES['profile_image'], 5);
            if ($validationError !== null) {
                $this->errorResponse($validationError, 400);
            }

            $tmpPath = $_FILES['profile_image']['tmp_name'];
            $finfo = new \finfo(FILEINFO_MIME_TYPE);
            $mimeType = $finfo->file($tmpPath);
            $ext = match ($mimeType) {
                'image/jpeg' => 'jpg',
                'image/png'  => 'png',
                'image/webp' => 'webp',
                default      => 'png'
            };

            // Hybrid upload: local backup only on localhost, direct Cloudinary upload on Vercel
            if (getenv('VERCEL') === '1') {
                $cloudUrl = $this->uploadToCloudinary($tmpPath, 'client_profiles');
                if (!$cloudUrl) {
                    $this->errorResponse("Failed to upload image.", 500);
                }
                $profilePicPath = $cloudUrl;
            } else {
                $fileName = uniqid('client_', true) . '.' . $ext;
                $uploadDir = __DIR__ . '/../../public/uploads/';
                if (!is_dir($uploadDir)) mkdir($uploadDir, 0755, true);

                $localPath = $uploadDir . $fileName;
                if (move_uploaded_file($tmpPath, $localPath)) {
                    $cloudUrl = $this->uploadToCloudinary($localPath, 'client_profiles');
                    if ($cloudUrl) {
                        $profilePicPath = $cloudUrl;
                        @unlink($localPath);
                    } else {
                        $savedPath = $this->convertLocalImageToWebp($localPath);
                        $profilePicPath = 'uploads/' . basename($savedPath);
                    }
                } else {
                    $this->errorResponse("Failed to save image.", 500);
                }
            }
        }

        try {
            $pdo = $this->database->connect();

            $dupStmt = $pdo->prepare("SELECT id FROM users WHERE email = ? AND id <> ?");
            $dupStmt->execute([$email, $clientId]);
            if ($dupStmt->fetch()) {
                $this->errorResponse("Email is already registered.", 409);
            }

            $query = "UPDATE users SET full_name = ?, email = ?";
            $params = [$fullName, $email];

            if ($newPassword !== '') {
                $query .= ", password_hash = ?";
                $params[] = password_hash($newPassword, PASSWORD_DEFAULT);
            }

            if ($profilePicPath !== null) {
                $query .= ", profile_image = ?";
                $params[] = $profilePicPath;
            }

            $query .= " WHERE id = ?";
            $params[] = $clientId;

            $stmt = $pdo->prepare($query);
            $stmt->execute($params);

            $_SESSION['client_name'] = $fullName;

            // Return full Cloudinary URL as-is, or relative path for local backups
            $fullImagePath = $profilePicPath
                ? ((strpos($profilePicPath, 'http') === 0) ? $profilePicPath : 'algraphybackend/public/' . $profilePicPath)
                : null;

            $this->sendJson([
                "status" => "success", 
                "message" => "Profile updated successfully.",
                "profile_image" => $fullImagePath
            ], 200);

        } catch (\PDOException $e) {
            error_log("ClientAuthController::updateProfile error: " . $e->getMessage());
            $this->errorResponse("Database error.", 500);
        }
    }

}
