<?php
declare(strict_types=1);

namespace AlGraphy\Controllers;

/**
 * AlGraphy Studio — General API Controller
 * 
 * TABLE OF CONTENTS:
 * 1. Namespace & Dependencies
 * 2. Class Definition & Property Promotion
 * 3. Employee Management
 * 4. Financial Reporting
 * 5. Profile Management & Secure Uploads
 * 6. Hero Section Management
 * 7. Services Section Management (NEW)
 * 8. Helper: Send JSON Response
 * 
 * @package AlGraphy\Controllers
 */

use AlGraphy\Database;
use AlGraphy\Traits\ValidationTrait;
use PDO;
use Exception;
use PDOException;

class ApiController extends BaseController
{
    // Integrating the ValidationTrait for clean security checks
    use ValidationTrait;

    /**
     * Constructor (Dependency Injection)
     */
    public function __construct(private Database $database) {}

    /**
     * Helper: Validates service image/GIF upload constraints (Size / MIME).
     * Allows JPG, PNG, WebP, and GIF (used by animated service cards).
     */
    private function validateServiceImageUpload(array $file, int $maxMb = 5): ?string
    {
        $maxSizeBytes = $maxMb * 1024 * 1024;
        if (($file['size'] ?? 0) > $maxSizeBytes) {
            return "File is too large. Max allowed is {$maxMb}MB.";
        }

        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $mimeType = $finfo->file($file['tmp_name']);
        $allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

        if (!in_array($mimeType, $allowedMimeTypes, true)) {
            return "Invalid file type. Only JPG, PNG, WebP, and GIF are allowed.";
        }

        return null;
    }

    /**
     * Helper: Safely maps an uploaded image's verified MIME type to a file extension.
     */
    private function getImageExtension(string $tmpPath): string
    {
        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        return match ($finfo->file($tmpPath)) {
            'image/jpeg' => 'jpg',
            'image/png'  => 'png',
            'image/webp' => 'webp',
            'image/gif'  => 'gif',
            default      => 'png'
        };
    }

    /* --- 3. Employee Management (Existing) --- */
    public function getEmployees(): void
    {
        $this->requireEmployeeAuth();

        $pdo = $this->database->connect();
        $stmt = $pdo->query("SELECT id, full_name, role, email FROM employees");
        $employees = $stmt->fetchAll();

        $this->sendJson($employees);
    }

    /* --- 4. Financial Reporting (Existing) --- */
    public function getFinancials(): void
    {
        $this->requireEmployeeAuth();

        $sql = "SELECT
                    DATE_FORMAT(COALESCE(p.Start_Date, p.End_Date, CURDATE()), '%Y-%m') AS month,
                    CAST(COALESCE(SUM(p.Budget), 0) AS DECIMAL(15, 2)) AS revenue,
                    CAST(COALESCE(SUM(t.project_cost), 0) AS DECIMAL(15, 2)) AS expenses
                FROM site_projects p
                LEFT JOIN (
                    SELECT tl.project_id, COALESCE(SUM(tl.Hours_worked * e.hourly_rate), 0) AS project_cost
                    FROM time_logs tl
                    LEFT JOIN employees e ON tl.employee_id = e.ID
                    GROUP BY tl.project_id
                ) t ON p.ID = t.project_id
                GROUP BY month
                ORDER BY month DESC";

        try {
            $pdo = $this->database->connect();
            $stmt = $pdo->query($sql);
            $financials = $stmt->fetchAll();
            $this->sendJson(["status" => "success", "data" => $financials]);
        } catch (PDOException $e) {
            error_log("getFinancials error: " . $e->getMessage());
            $this->errorResponse("Failed to fetch financial report.", 500);
        }
    }

    /* --- 5. Profile Management (Existing) --- */
    public function updateProfile(): void
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $fullName = trim((string)($_POST['full_name'] ?? ''));
        $email = filter_var($_POST['email'] ?? '', FILTER_VALIDATE_EMAIL);
        $newPassword = (string)($_POST['password'] ?? '');

        if ($fullName === '' || !$email) {
            $this->errorResponse("Full name and valid email are required", 400);
        }
        if ($newPassword !== '' && strlen($newPassword) < 8) {
            $this->errorResponse("Password must be at least 8 characters.", 400);
        }

        $profilePicPath = null;

        // Secure File Upload using ValidationTrait
        if ($this->hasUploadedFile('profile_image')) {
            $error = $this->validateImageUpload($_FILES['profile_image'], 5);
            if ($error) {
                $this->errorResponse($error, 400);
            }

            // Upload directly to Cloudinary from tmp_name
            $cloudUrl = $this->uploadToCloudinary($_FILES['profile_image']['tmp_name'], 'profiles');
            if (!$cloudUrl) {
                $this->errorResponse("Failed to upload profile image.", 500);
            }
            $profilePicPath = $cloudUrl;
        }

        try {
            $pdo = $this->database->connect();
            $sql = "UPDATE employees SET full_name = ?, email = ?" . ($profilePicPath ? ", profile_pic = ?" : "") . 
                   ($newPassword !== '' ? ", password = ?" : "") . " WHERE id = ?";
            
            $params = [$fullName, $email];
            if ($profilePicPath) $params[] = $profilePicPath;
            if ($newPassword !== '') $params[] = password_hash($newPassword, PASSWORD_BCRYPT);
            $params[] = $_SESSION['user_id'];

            $stmt = $pdo->prepare($sql);
            if ($stmt->execute($params)) {
                $response = ["status" => "success", "message" => "Profile updated successfully"];
                if ($profilePicPath) {
                    $response["profile_image"] = $profilePicPath;
                }
                $this->sendJson($response);
            } else {
                $this->errorResponse("Update failed", 500);
            }
        } catch (PDOException $e) {
            error_log("updateProfile error: " . $e->getMessage());
            $this->errorResponse("Database error during profile update.", 500);
        }
    }

    /* --- 6. Hero Section Management (Existing) --- */
    public function getHero(): void
    {
        $pdo = $this->database->connect();
        $stmt = $pdo->query("SELECT * FROM site_hero WHERE id = 1");
        $hero = $stmt->fetch();

        if ($hero) {
            $hero['bg_video'] = $hero['bg_video_url'];
            $hero['showreel_video'] = $hero['showreel_video_url'];
            $this->sendJson(["status" => "success", "hero" => $hero]);
        } else {
            $this->errorResponse("No hero data found", 404);
        }
    }

    public function updateHero(): void
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $subtitle = trim((string)($_POST['subtitle'] ?? ''));
        $title = trim((string)($_POST['title'] ?? ''));

        $updates = ["subtitle = ?", "title = ?"];
        $params = [$subtitle, $title];

        $videoFields = ['hero_bg_video' => 'bg_video_url', 'showreel_video' => 'showreel_video_url'];

        foreach ($videoFields as $fileKey => $dbColumn) {
            // Priority 1: Direct URL from frontend (validated HTTPS Cloudinary URL only)
            $directUrlKey = $fileKey . '_url_direct';
            if (!empty($_POST[$directUrlKey])) {
                $directUrl = trim((string)$_POST[$directUrlKey]);
                if (!$this->isValidCloudinaryUrl($directUrl)) {
                    $this->errorResponse("Invalid media URL. Only HTTPS Cloudinary URLs are allowed.", 400);
                }
                $updates[] = "$dbColumn = ?";
                $params[] = $directUrl;
                continue;
            }

            // Priority 2: Traditional File Upload (Serverless Friendly)
            if ($this->hasUploadedFile($fileKey)) {
                $finfo = new \finfo(FILEINFO_MIME_TYPE);
                $mimeType = $finfo->file($_FILES[$fileKey]['tmp_name']);
                if (strpos((string)$mimeType, 'video/') !== 0) {
                    $this->errorResponse("Invalid video file type.", 400);
                }
                $cloudUrl = $this->uploadToCloudinary($_FILES[$fileKey]['tmp_name'], 'hero_videos');
                if (!$cloudUrl) {
                    $this->errorResponse("Failed to upload video.", 500);
                }
                $updates[] = "$dbColumn = ?";
                $params[] = $cloudUrl;
            }
        }

        try {
            $pdo = $this->database->connect();
            $sql = "UPDATE site_hero SET " . implode(", ", $updates) . " WHERE id = 1";
            $stmt = $pdo->prepare($sql);
            
            if ($stmt->execute($params)) {
                $this->sendJson(["status" => "success", "message" => "Hero updated successfully"]);
            } else {
                $this->errorResponse("Update failed", 500);
            }
        } catch (PDOException $e) {
            error_log("updateHero error: " . $e->getMessage());
            $this->errorResponse("Database error during hero update.", 500);
        }
    }

    /* --- 7. Services Section Management (NEW) --- */
    
    /**
     * Get all categories and their nested services
     */
    public function getServicesData(): void
    {
        $pdo = $this->database->connect();
        
        // Fetch Categories
        $catStmt = $pdo->query("SELECT * FROM service_categories ORDER BY display_order ASC");
        $categories = $catStmt->fetchAll();

        // Fetch Services
        $svcStmt = $pdo->query("SELECT * FROM site_services ORDER BY category_id, display_order ASC");
        $services = $svcStmt->fetchAll();

        // Nest services into categories for easier frontend rendering
        foreach ($categories as &$cat) {
            $cat['services'] = array_filter($services, fn($s) => $s['category_id'] == $cat['id']);
            $cat['services'] = array_values($cat['services']); // Reset keys
        }

        $this->sendJson(["status" => "success", "categories" => $categories]);
    }

    /**
     * Update a specific service category (The Section Tab)
     */
    public function updateCategory(): void
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $id = (int)($_POST['id'] ?? 0);
        $name = trim((string)($_POST['name'] ?? ''));

        if ($id <= 0 || $name === '') {
            $this->errorResponse("Missing category ID or name", 400);
        }

        try {
            $pdo = $this->database->connect();
            $stmt = $pdo->prepare("UPDATE service_categories SET name = ? WHERE id = ?");
            
            if ($stmt->execute([$name, $id])) {
                $this->sendJson(["status" => "success", "message" => "Tab button updated successfully"]);
            } else {
                $this->errorResponse("Failed to update category", 500);
            }
        } catch (PDOException $e) {
            error_log("updateCategory error: " . $e->getMessage());
            $this->errorResponse("Database error during category update.", 500);
        }
    }

    public function addCategory(): void
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $name = trim((string)($_POST['name'] ?? ''));
        if ($name === '') {
            $this->errorResponse("Section name is required", 400);
        }

        try {
            $pdo = $this->database->connect();
            
            // LIMIT CHECK: Max 5 Sections
            $count = $pdo->query("SELECT COUNT(*) FROM service_categories")->fetchColumn();
            if ($count >= 5) {
                $this->errorResponse("Maximum limit reached (5 sections). Please delete an existing section first.", 400);
            }

            $slug = strtolower(trim(preg_replace('/[^A-Za-z0-9-]+/', '-', $name)));
            $order = (int)$count + 1;

            $stmt = $pdo->prepare("INSERT INTO service_categories (name, slug, display_order) VALUES (?, ?, ?)");
            if ($stmt->execute([$name, $slug, $order])) {
                $this->sendJson(["status" => "success", "message" => "New section created"]);
            } else {
                $this->errorResponse("Failed to create section", 500);
            }
        } catch (PDOException $e) {
            error_log("addCategory error: " . $e->getMessage());
            $this->errorResponse("Database error during category creation.", 500);
        }
    }

    public function deleteCategory(): void
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $id = (int)($_POST['id'] ?? 0);
        if ($id <= 0) {
            $this->errorResponse("Missing ID", 400);
        }

        $pdo = $this->database->connect();
        $pdo->beginTransaction();

        try {
            // 1. Delete all services linked to this category
            $pdo->prepare("DELETE FROM site_services WHERE category_id = ?")->execute([$id]);
            
            // 2. Delete the category itself
            $pdo->prepare("DELETE FROM service_categories WHERE id = ?")->execute([$id]);

            $pdo->commit();
            $this->sendJson(["status" => "success", "message" => "Section and associated services deleted"]);
        } catch (\Exception $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            error_log("deleteCategory error: " . $e->getMessage());
            $this->errorResponse("Delete failed.", 500);
        }
    }

    public function addService(): void
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $categoryId = (int)($_POST['category_id'] ?? 0);
        if ($categoryId <= 0) {
            $this->errorResponse("Missing category ID", 400);
        }

        $title = trim((string)($_POST['Service_Name'] ?? 'New Service'));
        $desc = trim((string)($_POST['description'] ?? ''));
        $price = trim((string)($_POST['Base_Price'] ?? '$0'));
        $duration = trim((string)($_POST['Delivery_Time'] ?? 'TBD'));
        
        $includes_raw = trim((string)($_POST['Service_Includes'] ?? ''));
        $tech_raw = trim((string)($_POST['Technology_Stack'] ?? ''));
        $includes = json_encode(array_values(array_filter(array_map('trim', explode(',', $includes_raw)))));
        $tech = json_encode(array_values(array_filter(array_map('trim', explode(',', $tech_raw)))));

        $imageUrl = 'Assets/GIF/strategy.gif'; // Default
        
        if ($this->hasUploadedFile('service_image')) {
            $error = $this->validateServiceImageUpload($_FILES['service_image'], 5);
            if ($error !== null) {
                $this->errorResponse($error, 400);
            }
            $cloudUrl = $this->uploadToCloudinary($_FILES['service_image']['tmp_name'], 'services');
            if (!$cloudUrl) {
                $this->errorResponse("Failed to upload service image.", 500);
            }
            $imageUrl = $cloudUrl;
        }

        try {
            $pdo = $this->database->connect();

            // LIMIT CHECK: Max 8 Services per Category
            $count = $pdo->prepare("SELECT COUNT(*) FROM site_services WHERE category_id = ?");
            $count->execute([$categoryId]);
            if ((int)$count->fetchColumn() >= 8) {
                $this->errorResponse("Maximum limit reached (8 services per section).", 400);
            }

            // Calculate Next display_order for this specific category
            $orderStmt = $pdo->prepare("SELECT COALESCE(MAX(display_order), 0) FROM site_services WHERE category_id = ?");
            $orderStmt->execute([$categoryId]);
            $nextOrder = (int)$orderStmt->fetchColumn() + 1;

            $sql = "INSERT INTO site_services (category_id, Service_Name, description, Base_Price, Delivery_Time, Service_Includes, Technology_Stack, image_url, display_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)";
            $stmt = $pdo->prepare($sql);
            
            if ($stmt->execute([$categoryId, $title, $desc, $price, $duration, $includes, $tech, $imageUrl, $nextOrder])) {
                $this->sendJson(["status" => "success", "message" => "New service added to section"]);
            } else {
                $this->errorResponse("Failed to add service", 500);
            }
        } catch (PDOException $e) {
            error_log("addService error: " . $e->getMessage());
            $this->errorResponse("Database error while adding service.", 500);
        }
    }

    public function deleteService(): void
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $id = (int)($_POST['id'] ?? 0);
        if ($id <= 0) {
            $this->errorResponse("Missing ID", 400);
        }

        try {
            $pdo = $this->database->connect();
            $stmt = $pdo->prepare("DELETE FROM site_services WHERE id = ?");
            
            if ($stmt->execute([$id])) {
                $this->sendJson(["status" => "success", "message" => "Service deleted successfully"]);
            } else {
                $this->errorResponse("Delete failed", 500);
            }
        } catch (PDOException $e) {
            error_log("deleteService error: " . $e->getMessage());
            $this->errorResponse("Database error during service deletion.", 500);
        }
    }

    public function updateService(): void
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $id = (int)($_POST['id'] ?? 0);
        if ($id <= 0) {
            $this->errorResponse("Missing service ID", 400);
        }

        $title = trim((string)($_POST['Service_Name'] ?? ''));
        $desc = trim((string)($_POST['description'] ?? ''));
        $price = trim((string)($_POST['Base_Price'] ?? ''));
        $duration = trim((string)($_POST['Delivery_Time'] ?? ''));
        
        $includes_raw = trim((string)($_POST['Service_Includes'] ?? ''));
        $tech_raw = trim((string)($_POST['Technology_Stack'] ?? ''));

        $includes_arr = array_filter(array_map('trim', explode(',', $includes_raw)));
        $tech_arr = array_filter(array_map('trim', explode(',', $tech_raw)));

        $includes = json_encode(array_values($includes_arr));
        $tech = json_encode(array_values($tech_arr));

        $updates = [
            "Service_Name = ?", "description = ?", "Base_Price = ?", 
            "Delivery_Time = ?", "Service_Includes = ?", "Technology_Stack = ?"
        ];
        $params = [$title, $desc, $price, $duration, $includes, $tech];

        // Handle Image / GIF Upload
        if ($this->hasUploadedFile('service_image')) {
            $error = $this->validateServiceImageUpload($_FILES['service_image'], 5);
            if ($error !== null) {
                $this->errorResponse($error, 400);
            }
            $cloudUrl = $this->uploadToCloudinary($_FILES['service_image']['tmp_name'], 'services');
            if (!$cloudUrl) {
                $this->errorResponse("Failed to upload service image.", 500);
            }
            $updates[] = "image_url = ?";
            $params[] = $cloudUrl;
        }

        $params[] = $id; // Add ID for WHERE clause
        $sql = "UPDATE site_services SET " . implode(", ", $updates) . " WHERE id = ?";
        
        try {
            $pdo = $this->database->connect();
            $stmt = $pdo->prepare($sql);
            if ($stmt->execute($params)) {
                $this->sendJson(["status" => "success", "message" => "Service updated successfully"]);
            } else {
                $this->errorResponse("Update failed during execution", 500);
            }
        } catch (\Exception $e) {
            error_log("updateService error: " . $e->getMessage());
            $this->errorResponse("Database error during service update.", 500);
        }
    }

    /**
     * Projects Section Management
     */
    
    public function getProjectStats(): void
    {
        $this->requireEmployeeAuth();

        $pdo = $this->database->connect();

        // Single conditional aggregation query for time-based and completion metrics
        $row = $pdo->query("
            SELECT
                COALESCE(SUM(CASE WHEN Start_Date = CURDATE() THEN 1 ELSE 0 END), 0) AS today_count,
                COALESCE(SUM(CASE WHEN Start_Date >= DATE_SUB(CURDATE(), INTERVAL 7 DAY) THEN 1 ELSE 0 END), 0) AS week_count,
                COALESCE(SUM(CASE WHEN Start_Date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY) THEN 1 ELSE 0 END), 0) AS month_count,
                COUNT(*) AS total_count,
                COALESCE(SUM(CASE WHEN Status = 'Completed' THEN 1 ELSE 0 END), 0) AS completed_count
            FROM site_projects
        ")->fetch();

        $todayCount = (int)($row['today_count'] ?? 0);
        $weekCount = (int)($row['week_count'] ?? 0);
        $monthCount = (int)($row['month_count'] ?? 0);
        $total = (int)($row['total_count'] ?? 0) ?: 1;
        $completed = (int)($row['completed_count'] ?? 0);
        $percentage = round(($completed / $total) * 100);

        $this->sendJson([
            "status" => "success",
            "stats" => [
                "today" => $todayCount,
                "week" => $weekCount,
                "month" => $monthCount,
                "total" => $total,
                "completed" => $completed,
                "percentage" => $percentage
            ]
        ]);
    }

    public function getRecentProjects(): void
    {
        $this->requireEmployeeAuth();

        $pdo = $this->database->connect();
        $stmt = $pdo->query("SELECT Project_name, Main_Image FROM site_projects ORDER BY ID DESC LIMIT 6");
        $projects = $stmt->fetchAll();
        $this->sendJson(["status" => "success", "projects" => $projects]);
    }

    public function getProjectsData(): void
    {
        $this->requireEmployeeAuth();

        $pdo = $this->database->connect();
               // Fetch Projects
        $stmt = $pdo->query("SELECT * FROM site_projects ORDER BY ID ASC");
        $projects = $stmt->fetchAll();
        
        // Fetch Gallery Images
        $galleryStmt = $pdo->query("SELECT * FROM project_gallery");
        $gallery = $galleryStmt->fetchAll();
        $galleryMap = [];
        foreach($gallery as $img) {
            $galleryMap[$img['project_id']][] = $img['Image_URL'];
        }

        // Attach gallery to projects
        foreach($projects as &$p) {
            $p['gallery'] = $galleryMap[$p['ID']] ?? [];
        }

        // Fetch Section Settings
        $setStmt = $pdo->query("SELECT * FROM site_settings WHERE setting_key IN ('projects_section_title', 'projects_section_subtitle')");
        $settings = $setStmt->fetchAll();
        $formattedSettings = [];
        foreach($settings as $s) $formattedSettings[$s['setting_key']] = $s['setting_value'];

        $this->sendJson([
            "status" => "success", 
            "projects" => $projects,
            "settings" => $formattedSettings
        ]);
    }

    public function addProject(): void
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $title = trim((string)($_POST['Project_name'] ?? ''));
        if ($title === '') {
            $this->errorResponse("Project name is required.", 400);
        }

        $desc = trim((string)($_POST['Description'] ?? ''));
        $category = trim((string)($_POST['Service_Category'] ?? ''));
        
        $budgetRaw = $_POST['Budget'] ?? '0';
        $budget = !empty($budgetRaw) ? (float)filter_var($budgetRaw, FILTER_SANITIZE_NUMBER_FLOAT, FILTER_FLAG_ALLOW_FRACTION) : 0;
        
        $status = trim((string)($_POST['Status'] ?? 'Planning'));
        if (!in_array($status, ['Planning', 'Active', 'Completed'], true)) {
            $this->errorResponse("Invalid project status. Must be Planning, Active, or Completed.", 400);
        }
        $client_id = !empty($_POST['client_id']) ? (int)$_POST['client_id'] : null;
        
        $startDate = $this->validateDateYmd($_POST['Start_Date'] ?? null, 'Start_Date');
        $endDate = $this->validateDateYmd($_POST['End_Date'] ?? null, 'End_Date');

        $features_raw = trim((string)($_POST['Key_Features'] ?? ''));
        $features_arr = array_filter(array_map('trim', explode(',', $features_raw)));
        $features = json_encode(array_values($features_arr));

        $mainImage = 'Assets/image/Aura.webp'; // Default
        
        // Handle Image Upload during addition
        if ($this->hasUploadedFile('project_image')) {
            $error = $this->validateImageUpload($_FILES['project_image'], 5);
            if ($error !== null) {
                $this->errorResponse($error, 400);
            }
            $cloudUrl = $this->uploadToCloudinary($_FILES['project_image']['tmp_name'], 'projects');
            if (!$cloudUrl) {
                $this->errorResponse("Failed to upload project image.", 500);
            }
            $mainImage = $cloudUrl;
        }

        $pdo = $this->database->connect();
        $sql = "INSERT INTO `site_projects` (`Project_name`, `Description`, `Service_Category`, `Budget`, `Status`, `client_id`, `Start_Date`, `End_Date`, `Key_Features`, `Main_Image`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        $params = [$title, $desc, $category, $budget, $status, $client_id, $startDate, $endDate, $features, $mainImage];

        try {
            $pdo->beginTransaction();
            $stmt = $pdo->prepare($sql);
            if (!$stmt->execute($params)) {
                $pdo->rollBack();
                $this->errorResponse("Insert failed at execution level", 500);
            }
            $projId = $pdo->lastInsertId();

            // Handle Gallery Uploads (Max 4)
            if (isset($_FILES['project_gallery'])) {
                $this->handleGalleryUpload($pdo, $projId, $_FILES['project_gallery']);
            }
            $pdo->commit();
            $this->sendJson(["status" => "success", "id" => $projId, "message" => "Project created with gallery"]);
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            error_log("addProject error: " . $e->getMessage());
            $this->errorResponse("Database error during addition.", 500);
        }
    }

    public function updateProject(): void
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $id = (int)($_POST['id'] ?? 0);
        if ($id <= 0) {
            $this->errorResponse("Invalid project ID", 400);
        }

        $title = trim((string)($_POST['Project_name'] ?? ''));
        if ($title === '') {
            $this->errorResponse("Project name is required.", 400);
        }

        $desc = trim((string)($_POST['Description'] ?? ''));
        $category = trim((string)($_POST['Service_Category'] ?? ''));
        
        $budgetRaw = $_POST['Budget'] ?? '0';
        $budget = !empty($budgetRaw) ? (float)filter_var($budgetRaw, FILTER_SANITIZE_NUMBER_FLOAT, FILTER_FLAG_ALLOW_FRACTION) : 0;
        
        $status = trim((string)($_POST['Status'] ?? 'Planning'));
        if (!in_array($status, ['Planning', 'Active', 'Completed'], true)) {
            $this->errorResponse("Invalid project status. Must be Planning, Active, or Completed.", 400);
        }
        $client_id = !empty($_POST['client_id']) ? (int)$_POST['client_id'] : null;
        
        $startDate = $this->validateDateYmd($_POST['Start_Date'] ?? null, 'Start_Date');
        $endDate = $this->validateDateYmd($_POST['End_Date'] ?? null, 'End_Date');
        
        $features_raw = trim((string)($_POST['Key_Features'] ?? ''));
        $features_arr = array_filter(array_map('trim', explode(',', $features_raw)));
        $features = json_encode(array_values($features_arr));

        $updates = [
            "`Project_name` = ?", "`Description` = ?", "`Service_Category` = ?", 
            "`Key_Features` = ?", "`Budget` = ?", "`Status` = ?", 
            "`client_id` = ?", "`Start_Date` = ?", "`End_Date` = ?"
        ];
        $params = [$title, $desc, $category, $features, $budget, $status, $client_id, $startDate, $endDate];

        if ($this->hasUploadedFile('project_image')) {
            $error = $this->validateImageUpload($_FILES['project_image'], 5);
            if ($error !== null) {
                $this->errorResponse($error, 400);
            }

            if (getenv('VERCEL') === '1') {
                $cloudUrl = $this->uploadToCloudinary($_FILES['project_image']['tmp_name'], 'projects');
                if (!$cloudUrl) {
                    $this->errorResponse("Failed to upload project image.", 500);
                }
                $updates[] = "`Main_Image` = ?";
                $params[] = $cloudUrl;
            } else {
                $uploadDir = __DIR__ . '/../../public/uploads/projects/';
                if (!is_dir($uploadDir)) mkdir($uploadDir, 0755, true);
                
                $ext = $this->getImageExtension($_FILES['project_image']['tmp_name']);
                $name = uniqid('proj_', true) . '.' . $ext;
                $localPath = $uploadDir . $name;
                
                if (move_uploaded_file($_FILES['project_image']['tmp_name'], $localPath)) {
                    $cloudUrl = $this->uploadToCloudinary($localPath, 'projects');
                    if ($cloudUrl) {
                        $updates[] = "`Main_Image` = ?";
                        $params[] = $cloudUrl;
                        @unlink($localPath);
                    } else {
                        $savedPath = $this->convertLocalImageToWebp($localPath);
                        $updates[] = "`Main_Image` = ?";
                        $params[] = 'uploads/projects/' . basename($savedPath);
                    }
                } else {
                    $this->errorResponse("Failed to save project image.", 500);
                }
            }
        }

        $params[] = $id;
        $pdo = $this->database->connect();
        try {
            $pdo->beginTransaction();
            $sql = "UPDATE `site_projects` SET " . implode(", ", $updates) . " WHERE `ID` = ?";
            
            if (!$pdo->prepare($sql)->execute($params)) {
                $pdo->rollBack();
                $this->errorResponse("Update failed during execution", 500);
            }

            // Handle Gallery Uploads (Max 4)
            if (isset($_FILES['project_gallery'])) {
                $this->handleGalleryUpload($pdo, $id, $_FILES['project_gallery']);
            }

            $pdo->commit();
            $this->sendJson(["status" => "success", "message" => "Project updated with gallery"]);
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            error_log("updateProject error: " . $e->getMessage());
            $this->errorResponse("Database error during update.", 500);
        }
    }

    public function deleteProject(): void
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $id = (int)($_POST['id'] ?? 0);
        if ($id <= 0) {
            $this->errorResponse("Invalid project ID", 400);
        }

        $pdo = $this->database->connect();
        try {
            $pdo->beginTransaction();

            $pdo->prepare("DELETE FROM project_gallery WHERE project_id = ?")->execute([$id]);
            $pdo->prepare("DELETE FROM time_logs WHERE project_id = ?")->execute([$id]);

            $stmt = $pdo->prepare("DELETE FROM site_projects WHERE ID = ?");
            $stmt->execute([$id]);

            if ($stmt->rowCount() === 0) {
                $pdo->rollBack();
                $this->errorResponse("Project not found", 404);
            }

            $pdo->commit();
            $this->sendJson(["status" => "success", "message" => "Project deleted"]);
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            error_log("deleteProject error: " . $e->getMessage());
            $this->errorResponse("Delete failed", 500);
        }
    }

    public function updateProjectSettings(): void
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $title = trim((string)($_POST['title'] ?? ''));

        try {
            $pdo = $this->database->connect();
            $stmt = $pdo->prepare(
                "INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?)
                 ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)"
            );
            $stmt->execute(['projects_section_title', $title]);

            if (array_key_exists('subtitle', $_POST)) {
                $subtitle = trim((string)$_POST['subtitle']);
                $stmt->execute(['projects_section_subtitle', $subtitle]);
            }

            $this->sendJson(["status" => "success", "message" => "Heading updated"]);
        } catch (PDOException $e) {
            error_log("updateProjectSettings error: " . $e->getMessage());
            $this->errorResponse("Failed to update settings.", 500);
        }
    }

    /**
     * =========================================
     * CLIENTS MANAGEMENT
     * =========================================
     */
    public function getClientsData(): void
    {
        $this->requireEmployeeAuth();

        $pdo = $this->database->connect();
        $stmt = $pdo->query("SELECT * FROM clients ORDER BY ID DESC");
        $this->sendJson([
            "status" => "success",
            "clients" => $stmt->fetchAll()
        ]);
    }

    public function addClient(): void
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $name = trim((string)($_POST['company_name'] ?? ''));
        $email = filter_var(trim((string)($_POST['contact_email'] ?? '')), FILTER_VALIDATE_EMAIL);

        if ($name === '' || !$email) {
            $this->errorResponse("Company name and valid email are required", 400);
        }

        $pdo = $this->database->connect();
        $stmt = $pdo->prepare("INSERT INTO clients (Company_name, Contact_email) VALUES (?, ?)");
        
        try {
            if ($stmt->execute([$name, $email])) {
                $this->sendJson(["status" => "success", "message" => "Client registered successfully"]);
            } else {
                $this->errorResponse("Failed to create client", 500);
            }
        } catch (PDOException $e) {
            error_log("addClient error: " . $e->getMessage());
            $this->errorResponse("Database error.", 500);
        }
    }

    public function updateClient(): void
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $id = filter_var($_POST['id'] ?? '', FILTER_VALIDATE_INT);
        $name = trim((string)($_POST['company_name'] ?? ''));
        $email = filter_var(trim((string)($_POST['contact_email'] ?? '')), FILTER_VALIDATE_EMAIL);

        if (!$id) $this->errorResponse("Invalid ID", 400);
        if ($name === '') $this->errorResponse("Company name is required", 400);
        if (!$email) $this->errorResponse("Valid email is required", 400);

        try {
            $pdo = $this->database->connect();
            $stmt = $pdo->prepare("UPDATE clients SET Company_name = ?, Contact_email = ? WHERE ID = ?");
            
            if ($stmt->execute([$name, $email, $id])) {
                $this->sendJson(["status" => "success", "message" => "Client updated successfully"]);
            } else {
                $this->errorResponse("Failed to update client", 500);
            }
        } catch (PDOException $e) {
            error_log("updateClient error: " . $e->getMessage());
            $this->errorResponse("Database error.", 500);
        }
    }

    public function deleteClient(): void
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $id = filter_var($_POST['id'] ?? '', FILTER_VALIDATE_INT);
        if (!$id) $this->errorResponse("Invalid ID", 400);

        try {
            $pdo = $this->database->connect();

            // Check for associated projects first
            $checkStmt = $pdo->prepare("SELECT COUNT(*) as project_count FROM site_projects WHERE client_id = ?");
            $checkStmt->execute([$id]);
            $result = $checkStmt->fetch();

            if ($result && (int)$result['project_count'] > 0) {
                $this->errorResponse(
                    "Cannot delete client. This client has " . $result['project_count'] . " associated project(s). Please delete or reassign projects first.",
                    400,
                    ["error" => "dependency_error"]
                );
            }

            $stmt = $pdo->prepare("DELETE FROM clients WHERE ID = ?");
            
            if ($stmt->execute([$id])) {
                $this->sendJson(["status" => "success", "message" => "Client deleted successfully"]);
            } else {
                $this->errorResponse("Delete failed", 500);
            }
        } catch (PDOException $e) {
            error_log("deleteClient error: " . $e->getMessage());
            $this->errorResponse("Database error during client deletion.", 500);
        }
    }

    /**
     * =========================================
     * EMPLOYEES MANAGEMENT
     * =========================================
     */
    public function getEmployeesData(): void
    {
        $this->requireEmployeeAuth();

        $pdo = $this->database->connect();
        // Use SELECT * and strip password hashes so schema variations (e.g. missing joining_date) never trigger HTTP 500
        $stmt = $pdo->query("SELECT * FROM employees ORDER BY Full_name ASC");
        $employees = $stmt->fetchAll();
        foreach ($employees as &$emp) {
            unset($emp['Password'], $emp['password']);
        }
        unset($emp);

        $this->sendJson([
            "status" => "success",
            "employees" => $employees
        ]);
    }

    public function addEmployee(): void
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $name = trim((string)($_POST['full_name'] ?? ''));
        $role = trim((string)($_POST['role'] ?? 'Staff')) ?: 'Staff';
        $email = filter_var(trim((string)($_POST['email'] ?? '')), FILTER_VALIDATE_EMAIL);
        $rateRaw = $_POST['hourly_rate'] ?? 20.00;
        $joiningDate = $this->validateDateYmd($_POST['joining_date'] ?? null, 'joining_date') ?? date('Y-m-d');

        if ($name === '') {
            $this->errorResponse("Employee name is required.", 400);
        }
        if (!$email) {
            $this->errorResponse("Valid email is required.", 400);
        }
        if (!is_numeric($rateRaw) || (float)$rateRaw < 0) {
            $this->errorResponse("Hourly rate must be a non-negative number.", 400);
        }
        $rate = (float)$rateRaw;

        $profilePicPath = null;
        if ($this->hasUploadedFile('profile_pic')) {
            $error = $this->validateImageUpload($_FILES['profile_pic'], 5);
            if ($error !== null) {
                $this->errorResponse($error, 400);
            }

            if (getenv('VERCEL') === '1') {
                $cloudUrl = $this->uploadToCloudinary($_FILES['profile_pic']['tmp_name'], 'employees');
                if (!$cloudUrl) {
                    $this->errorResponse("Failed to upload employee photo.", 500);
                }
                $profilePicPath = $cloudUrl;
            } else {
                $uploadDir = __DIR__ . '/../../public/uploads/employees/';
                if (!is_dir($uploadDir)) mkdir($uploadDir, 0755, true);
                
                $fileExtension = $this->getImageExtension($_FILES['profile_pic']['tmp_name']);
                $fileName = 'emp_' . time() . '_' . uniqid() . '.' . $fileExtension;
                $targetPath = $uploadDir . $fileName;

                if (move_uploaded_file($_FILES['profile_pic']['tmp_name'], $targetPath)) {
                    $cloudUrl = $this->uploadToCloudinary($targetPath, 'employees');
                    if ($cloudUrl) {
                        $profilePicPath = $cloudUrl;
                        @unlink($targetPath);
                    } else {
                        $profilePicPath = 'uploads/employees/' . $fileName;
                    }
                } else {
                    $this->errorResponse("Failed to save employee photo.", 500);
                }
            }
        }

        try {
            $pdo = $this->database->connect();
            $hasJoiningDate = (bool)$pdo->query("SHOW COLUMNS FROM employees LIKE 'joining_date'")->fetch();
            if ($hasJoiningDate) {
                $stmt = $pdo->prepare("INSERT INTO employees (Full_name, Role, Email, hourly_rate, profile_pic, joining_date) VALUES (?, ?, ?, ?, ?, ?)");
                $insertParams = [$name, $role, $email, $rate, $profilePicPath, $joiningDate];
            } else {
                $stmt = $pdo->prepare("INSERT INTO employees (Full_name, Role, Email, hourly_rate, profile_pic) VALUES (?, ?, ?, ?, ?)");
                $insertParams = [$name, $role, $email, $rate, $profilePicPath];
            }

            if ($stmt->execute($insertParams)) {
                $this->sendJson(["status" => "success", "message" => "Employee added successfully"]);
            } else {
                $this->errorResponse("Failed to add employee", 500);
            }
        } catch (PDOException $e) {
            error_log("addEmployee error: " . $e->getMessage());
            $this->errorResponse("Database error.", 500);
        }
    }

    public function updateEmployee(): void
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $id = filter_var($_POST['id'] ?? '', FILTER_VALIDATE_INT);
        $name = trim((string)($_POST['full_name'] ?? ''));
        $role = trim((string)($_POST['role'] ?? ''));
        $email = filter_var(trim((string)($_POST['email'] ?? '')), FILTER_VALIDATE_EMAIL);
        $rateRaw = $_POST['hourly_rate'] ?? '';
        $joiningDate = $this->validateDateYmd($_POST['joining_date'] ?? null, 'joining_date');

        if (!$id) $this->errorResponse("Invalid ID", 400);
        if ($name === '') $this->errorResponse("Employee name is required.", 400);
        if (!$email) $this->errorResponse("Valid email is required", 400);
        if ($rateRaw === '' || !is_numeric($rateRaw) || (float)$rateRaw < 0) {
            $this->errorResponse("Hourly rate must be a non-negative number.", 400);
        }
        $hourlyRate = (float)$rateRaw;

        try {
            $pdo = $this->database->connect();
            $hasJoiningDate = (bool)$pdo->query("SHOW COLUMNS FROM employees LIKE 'joining_date'")->fetch();

            $updates = ["Full_name = ?", "Role = ?", "Email = ?", "hourly_rate = ?"];
            $params = [$name, $role, $email, $hourlyRate];
            if ($hasJoiningDate) {
                $updates[] = "joining_date = ?";
                $params[] = $joiningDate;
            }

            // Handle Profile Picture Upload (Hybrid Cloudinary)
            if ($this->hasUploadedFile('profile_pic')) {
                $error = $this->validateImageUpload($_FILES['profile_pic'], 5);
                if ($error !== null) {
                    $this->errorResponse($error, 400);
                }

                if (getenv('VERCEL') === '1') {
                    $cloudUrl = $this->uploadToCloudinary($_FILES['profile_pic']['tmp_name'], 'employees');
                    if (!$cloudUrl) {
                        $this->errorResponse("Failed to upload employee photo.", 500);
                    }
                    $updates[] = "profile_pic = ?";
                    $params[] = $cloudUrl;
                } else {
                    $uploadDir = __DIR__ . '/../../public/uploads/';
                    if (!is_dir($uploadDir)) mkdir($uploadDir, 0755, true);
                    
                    $ext = $this->getImageExtension($_FILES['profile_pic']['tmp_name']);
                    $picName = uniqid('profile_', true) . '.' . $ext;
                    $targetPath = $uploadDir . $picName;
                    
                    if (move_uploaded_file($_FILES['profile_pic']['tmp_name'], $targetPath)) {
                        $cloudUrl = $this->uploadToCloudinary($targetPath, 'employees');
                        if ($cloudUrl) {
                            $updates[] = "profile_pic = ?";
                            $params[] = $cloudUrl;
                            @unlink($targetPath);
                        } else {
                            $updates[] = "profile_pic = ?";
                            $params[] = 'uploads/' . $picName;
                        }
                    } else {
                        $this->errorResponse("Failed to save employee photo.", 500);
                    }
                }
            }

            $params[] = $id;
            $sql = "UPDATE employees SET " . implode(", ", $updates) . " WHERE ID = ?";
            
            if ($pdo->prepare($sql)->execute($params)) {
                $this->sendJson(["status" => "success", "message" => "Employee updated successfully"]);
            } else {
                $this->errorResponse("Failed to update employee", 500);
            }
        } catch (PDOException $e) {
            error_log("updateEmployee error: " . $e->getMessage());
            $this->errorResponse("Database error during employee update.", 500);
        }
    }

    public function deleteEmployee(): void
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $id = filter_var($_POST['id'] ?? '', FILTER_VALIDATE_INT);
        if (!$id) $this->errorResponse("Invalid ID", 400);

        $pdo = $this->database->connect();
        try {
            $pdo->beginTransaction();

            $checkStmt = $pdo->prepare("SELECT COUNT(*) AS log_count FROM time_logs WHERE employee_id = ?");
            $checkStmt->execute([$id]);
            $result = $checkStmt->fetch();

            if ($result && (int)$result['log_count'] > 0) {
                $pdo->rollBack();
                $this->errorResponse(
                    "Cannot delete employee. This employee has " . $result['log_count'] . " associated time log(s). Please clear or reassign project assignments first.",
                    400,
                    ["error" => "dependency_error"]
                );
            }

            $stmt = $pdo->prepare("DELETE FROM employees WHERE ID = ?");
            $stmt->execute([$id]);

            if ($stmt->rowCount() === 0) {
                $pdo->rollBack();
                $this->errorResponse("Employee not found", 404);
            }

            $pdo->commit();
            $this->sendJson(["status" => "success", "message" => "Employee deleted"]);
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            error_log("deleteEmployee error: " . $e->getMessage());
            $this->errorResponse("Delete failed", 500);
        }
    }

    /**
     * Public endpoint to capture contact form inquiries (Leads).
     */
    public function submitLead(): void
    {
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            $this->sendJson(["status" => "error", "message" => "Method not allowed"], 405);
        }

        $name = strip_tags(trim((string)($_POST['name'] ?? '')));
        $phone = strip_tags(trim((string)($_POST['phone'] ?? '')));
        $email = filter_var(trim((string)($_POST['email'] ?? '')), FILTER_VALIDATE_EMAIL);

        if (empty($name) || empty($phone) || !$email) {
            $this->sendJson(["status" => "error", "message" => "Full name, phone, and a valid email address are required."], 400);
        }

        // Strict date validation (YYYY-MM-DD)
        $dateRaw = trim((string)($_POST['date'] ?? ''));
        $date = null;
        if ($dateRaw !== '') {
            if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $dateRaw, $dm) || !checkdate((int)$dm[2], (int)$dm[3], (int)$dm[1])) {
                $this->sendJson(["status" => "error", "message" => "Invalid appointment date format. Use YYYY-MM-DD."], 400);
            }
            $date = $dateRaw;
        }

        // Strict time validation (HH:MM or allowed contact form slot strings)
        $timeRaw = trim((string)($_POST['time'] ?? ''));
        $timeValue = null;
        $allowedSlots = ['Morning (9AM - 12PM)', 'Evening (1PM - 5PM)'];
        if ($timeRaw !== '') {
            $isClockTime = (bool)preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/', $timeRaw);
            $isAllowedSlot = in_array($timeRaw, $allowedSlots, true);
            if (!$isClockTime && !$isAllowedSlot) {
                $this->sendJson(["status" => "error", "message" => "Invalid preferred time selection."], 400);
            }
            $timeValue = $timeRaw;
        }

        try {
            $pdo = $this->database->connect();
            // Using reverse quotes for table/column names to avoid reserved keyword conflicts
            $sql = "INSERT INTO `potential_clients` (`Client_Name`, `Phone_Number`, `Email_Address`, `Appointment_Date`, `Preferred_Time`) VALUES (?, ?, ?, ?, ?)";
            $stmt = $pdo->prepare($sql);
            
            if ($stmt->execute([$name, $phone, $email, $date, $timeValue])) {
                $this->sendJson([
                    "status" => "success", 
                    "title" => "Great choice!",
                    "message" => "Your inquiry is on its way. Our team will reach out to you shortly to discuss your vision."
                ]);
            } else {
                $this->sendJson(["status" => "error", "message" => "Execution failed without exception."], 500);
            }
        } catch (\Exception $e) {
            error_log("submitLead error: " . $e->getMessage());
            $this->sendJson(["status" => "error", "message" => "Database error."], 500);
        }
    }

    /**
     * Get all leads for admin
     */
    public function getLeads(): void
    {
        $this->requireEmployeeAuth();

        $pdo = $this->database->connect();
        $stmt = $pdo->query("SELECT * FROM potential_clients ORDER BY Created_At DESC");
        $this->sendJson(["status" => "success", "leads" => $stmt->fetchAll()]);
    }

    /**
     * Update lead contact status
     */
    public function updateLeadStatus(): void
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $id = (int)($_POST['id'] ?? 0);
        $status = trim((string)($_POST['status'] ?? 'Pending'));

        if ($id <= 0) $this->errorResponse("Missing ID", 400);
        if (!in_array($status, ['Pending', 'Contacted'], true)) {
            $this->errorResponse("Invalid lead status. Must be Pending or Contacted.", 400);
        }

        try {
            $pdo = $this->database->connect();
            $stmt = $pdo->prepare("UPDATE potential_clients SET status = ? WHERE ID = ?");
            
            if ($stmt->execute([$status, $id])) {
                $this->sendJson(["status" => "success", "message" => "Lead status updated"]);
            } else {
                $this->errorResponse("Update failed", 500);
            }
        } catch (PDOException $e) {
            error_log("updateLeadStatus error: " . $e->getMessage());
            $this->errorResponse("Database error during lead update.", 500);
        }
    }


    /**
     * Stats Analytics (The Master Query)
     * Aggregates by Project and lists all involved employees.
     */
    public function getStatsMaster(): void
    {
        $this->requireEmployeeAuth();

        $pdo = $this->database->connect();
        
        $sql = "SELECT 
            p.ID AS Project_ID,
            p.Project_name,
            c.Company_name,
            GROUP_CONCAT(DISTINCT e.Full_name SEPARATOR ', ') AS Employee_Names,
            COALESCE(SUM(e.hourly_rate), 0) AS Employee_Rates,
            p.Budget AS Project_Budget,
            COALESCE(SUM(t.emp_hours), 0) AS Total_Hours_Worked,
            CAST(COALESCE(SUM(t.emp_hours * e.hourly_rate), 0) AS DECIMAL(15, 2)) AS Total_Cost
        FROM site_projects p
        LEFT JOIN clients c ON p.client_id = c.ID
        LEFT JOIN (
            SELECT project_id, employee_id, SUM(Hours_worked) AS emp_hours
            FROM time_logs
            GROUP BY project_id, employee_id
        ) t ON p.ID = t.project_id
        LEFT JOIN employees e ON t.employee_id = e.ID
        GROUP BY 
            p.ID, p.Project_name, c.Company_name, p.Budget
        ORDER BY p.ID ASC, Total_Cost DESC";

        try {
            $stmt = $pdo->query($sql);
            $this->sendJson(["status" => "success", "data" => $stmt->fetchAll()]);
        } catch (PDOException $e) {
            error_log("getStatsMaster error: " . $e->getMessage());
            $this->errorResponse("Failed to fetch stats.", 500);
        }
    }

    /**
     * Multi-resource project assignment (Sync Model)
     */
    public function logAssignment(): void
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $projectId = (int)($_POST['project_id'] ?? 0);
        $employeeIds = $_POST['employees'] ?? [];
        $hours = $_POST['hours'] ?? [];

        if ($projectId <= 0) {
            $this->errorResponse("Project ID required.", 400);
        }

        if (!is_array($employeeIds) || !is_array($hours)) {
            $this->errorResponse("Employees and hours must be arrays.", 400);
        }

        $aggregated = [];
        foreach ($employeeIds as $index => $rawEmpId) {
            $rawHours = $hours[$index] ?? '';
            if (trim((string)$rawEmpId) === '' && trim((string)$rawHours) === '') {
                continue;
            }
            $empId = filter_var($rawEmpId, FILTER_VALIDATE_INT);
            if ($empId === false || $empId <= 0 || !is_numeric($rawHours) || (float)$rawHours <= 0) {
                $this->errorResponse("Each assignment must specify a valid employee and hours greater than 0.", 400);
            }
            $aggregated[$empId] = ($aggregated[$empId] ?? 0.0) + (float)$rawHours;
        }

        $pdo = $this->database->connect();

        try {
            $pdo->beginTransaction();
            
            // First, clear existing assignments if any (Sync mode)
            $pdo->prepare("DELETE FROM time_logs WHERE project_id = ?")->execute([$projectId]);

            if (!empty($aggregated)) {
                $stmt = $pdo->prepare("INSERT INTO time_logs (project_id, employee_id, Hours_worked) VALUES (?, ?, ?)");
                foreach ($aggregated as $empId => $empHours) {
                    $stmt->execute([$projectId, $empId, $empHours]);
                }
            }
            $pdo->commit();
            $this->sendJson(["status" => "success", "message" => "Team resources successfully synchronized."]);
        } catch (\Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            error_log("logAssignment error: " . $e->getMessage());
            $this->errorResponse("Failed to synchronize team resources.", 500);
        }
    }

    /**
     * Clear all resources from a project
     */
    public function deleteAssignments(): void
    {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $projectId = (int)($_POST['project_id'] ?? 0);
        if ($projectId <= 0) $this->errorResponse("Invalid Project ID", 400);

        try {
            $pdo = $this->database->connect();
            $stmt = $pdo->prepare("DELETE FROM time_logs WHERE project_id = ?");
            
            if ($stmt->execute([$projectId])) {
                $this->sendJson(["status" => "success", "message" => "All resource logs cleared for this project."]);
            } else {
                $this->errorResponse("Purge failed", 500);
            }
        } catch (PDOException $e) {
            error_log("deleteAssignments error: " . $e->getMessage());
            $this->errorResponse("Database error while clearing assignments.", 500);
        }
    }
    
    /**
     * Get details for a specific project assignment (for editing)
     */
    public function getProjectAssignments(): void
    {
        $this->requireEmployeeAuth();

        $id = (int)($_GET['project_id'] ?? 0);
        $pdo = $this->database->connect();
        $stmt = $pdo->prepare("SELECT employee_id, Hours_worked FROM time_logs WHERE project_id = ?");
        $stmt->execute([$id]);
        $this->sendJson(["status" => "success", "assignments" => $stmt->fetchAll()]);
    }

    /**
     * Helper: Handle multi-file gallery uploads (Hybrid Cloudinary)
     */
    private function handleGalleryUpload($pdo, $projectId, $files): void
    {
        if (!isset($files['name']) || !is_array($files['name'])) {
            return;
        }

        $isVercel = getenv('VERCEL') === '1';
        $uploadDir = __DIR__ . '/../../public/uploads/projects/gallery/';
        if (!$isVercel && !is_dir($uploadDir)) {
            mkdir($uploadDir, 0755, true);
        }

        // Limit to 4 images
        $count = count($files['name']);
        $limit = min($count, 4);

        for ($i = 0; $i < $limit; $i++) {
            $err = $files['error'][$i] ?? UPLOAD_ERR_NO_FILE;
            if ($err === UPLOAD_ERR_NO_FILE) {
                continue;
            }
            if ($err !== UPLOAD_ERR_OK) {
                throw new \RuntimeException("Gallery file upload failed (error code {$err}).");
            }

            $singleFile = [
                'name' => $files['name'][$i],
                'size' => $files['size'][$i] ?? 0,
                'tmp_name' => $files['tmp_name'][$i],
            ];
            $validationError = $this->validateImageUpload($singleFile, 5);
            if ($validationError !== null) {
                throw new \RuntimeException($validationError);
            }

            if ($isVercel) {
                $cloudUrl = $this->uploadToCloudinary($files['tmp_name'][$i], 'project_gallery');
                if (!$cloudUrl) {
                    throw new \RuntimeException("Failed to upload gallery image to Cloudinary.");
                }
                $pdo->prepare("INSERT INTO project_gallery (project_id, Image_URL) VALUES (?, ?)")
                    ->execute([$projectId, $cloudUrl]);
            } else {
                $ext = $this->getImageExtension($files['tmp_name'][$i]);
                $name = uniqid('gal_' . $projectId . '_', true) . '.' . $ext;
                $localPath = $uploadDir . $name;
                
                if (move_uploaded_file($files['tmp_name'][$i], $localPath)) {
                    $cloudUrl = $this->uploadToCloudinary($localPath, 'project_gallery');
                    if ($cloudUrl) {
                        $pdo->prepare("INSERT INTO project_gallery (project_id, Image_URL) VALUES (?, ?)")
                            ->execute([$projectId, $cloudUrl]);
                        @unlink($localPath);
                    } else {
                        $savedPath = $this->convertLocalImageToWebp($localPath);
                        $pdo->prepare("INSERT INTO project_gallery (project_id, Image_URL) VALUES (?, ?)")
                            ->execute([$projectId, 'uploads/projects/gallery/' . basename($savedPath)]);
                    }
                }
            }
        }
    }

    /* --- 10. Footer Management (NEW) --- */
    public function getFooterData(): void {
        $pdo = $this->database->connect();
        $stmt = $pdo->query("SELECT * FROM site_footer_links ORDER BY category, order_index ASC");
        $links = $stmt->fetchAll();
        $this->sendJson(["status" => "success", "data" => $links]);
    }

    public function addFooterLink(): void {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $category = strtoupper(trim((string)($_POST['category'] ?? 'CONTACT')));
        $title = trim((string)($_POST['title'] ?? ''));
        $url = trim((string)($_POST['url'] ?? ''));

        if (!in_array($category, ['CONTACT', 'SOCIAL'], true)) {
            $this->errorResponse("Invalid category. Must be CONTACT or SOCIAL.", 400);
        }
        if ($title === '') {
            $this->errorResponse("Title is required", 400);
        }
        if ($url !== '' && !preg_match('#^(https?://|mailto:|tel:|/(?!/)|\#)#i', $url)) {
            $this->errorResponse("Invalid URL scheme.", 400);
        }

        try {
            $pdo = $this->database->connect();
            $stmt = $pdo->prepare("INSERT INTO site_footer_links (category, title, url) VALUES (?, ?, ?)");
            $stmt->execute([$category, $title, $url]);

            $this->sendJson(["status" => "success", "message" => "Link added"]);
        } catch (PDOException $e) {
            error_log("addFooterLink error: " . $e->getMessage());
            $this->errorResponse("Database error while adding footer link.", 500);
        }
    }

    public function updateFooterLink(): void {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $id = (int)($_POST['id'] ?? 0);
        $hasCategory = array_key_exists('category', $_POST) && trim((string)$_POST['category']) !== '';
        $category = $hasCategory ? strtoupper(trim((string)$_POST['category'])) : null;
        $title = trim((string)($_POST['title'] ?? ''));
        $url = trim((string)($_POST['url'] ?? ''));

        if ($id <= 0 || $title === '') {
            $this->errorResponse("ID and Title required", 400);
        }
        if ($category !== null && !in_array($category, ['CONTACT', 'SOCIAL'], true)) {
            $this->errorResponse("Invalid category. Must be CONTACT or SOCIAL.", 400);
        }
        if ($url !== '' && !preg_match('#^(https?://|mailto:|tel:|/(?!/)|\#)#i', $url)) {
            $this->errorResponse("Invalid URL scheme.", 400);
        }

        try {
            $pdo = $this->database->connect();
            if ($category !== null) {
                $stmt = $pdo->prepare("UPDATE site_footer_links SET category = ?, title = ?, url = ? WHERE id = ?");
                $stmt->execute([$category, $title, $url, $id]);
            } else {
                $stmt = $pdo->prepare("UPDATE site_footer_links SET title = ?, url = ? WHERE id = ?");
                $stmt->execute([$title, $url, $id]);
            }

            $this->sendJson(["status" => "success", "message" => "Link updated"]);
        } catch (PDOException $e) {
            error_log("updateFooterLink error: " . $e->getMessage());
            $this->errorResponse("Database error while updating footer link.", 500);
        }
    }

    public function deleteFooterLink(): void {
        $this->requirePostMethod();
        $this->verifySameOrigin();
        $this->requireEmployeeAuth();

        $id = (int)($_POST['id'] ?? 0);

        if ($id <= 0) {
            $this->errorResponse("Link ID required", 400);
        }

        try {
            $pdo = $this->database->connect();
            $stmt = $pdo->prepare("DELETE FROM site_footer_links WHERE id = ?");
            $stmt->execute([$id]);

            $this->sendJson(["status" => "success", "message" => "Link deleted"]);
        } catch (PDOException $e) {
            error_log("deleteFooterLink error: " . $e->getMessage());
            $this->errorResponse("Database error while deleting footer link.", 500);
        }
    }
}
