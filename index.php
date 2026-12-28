<?php
/**
 * AlGraphy Studio — Dynamic Gateway
 * 
 * TABLE OF CONTENTS:
 * 1. INITIALIZATION & DATA FETCHING
 * 2. HEADER & NAVIGATION (Hamburger & Auth)
 * 3. HERO SECTION (Dynamic Video & Title)
 * 4. SERVICES SECTION (Tabs & Dynamic Cards)
 * 5. PORTFOLIO SECTION (Cinematic Project Reveal)
 * 6. CONTACT SECTION (Interactive Form)
 * 7. FOOTER SECTION (Database-driven Links)
 * 8. MODALS & OVERLAYS (Project, Gallery, Contact)
 * 9. CLIENT-SIDE ARCHITECTURE (API, GSAP, Lenis)
 */

// Edge-cache public GET landing page only (before any output)
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET') {
    header('Cache-Control: public, s-maxage=60, stale-while-revalidate=300');
}

require_once __DIR__ . '/algraphybackend/src/Database.php';
$config = require __DIR__ . '/algraphybackend/src/config.php';

// Safe defaults if DB connection or any query fails
$pdo = null;
$hero = false;
$totalProjects = 0;
$totalClients = 0;
$yearsOfExp = 3;
$finalStructure = [];
$sectionTitle = 'PORTFOLIO';
$projects = [];
$groupedFooter = ['CONTACT' => [], 'SOCIAL' => []];

try {
    $db = new AlGraphy\Database(
        $config['db_host'],
        $config['db_name'],
        $config['db_user'],
        $config['db_pass'],
        (int)$config['db_port']
    );
    $pdo = $db->connect();

    // 1. Fetch Hero Data
    try {
        $stmt = $pdo->prepare("SELECT * FROM site_hero WHERE id = 1");
        $stmt->execute();
        $hero = $stmt->fetch(PDO::FETCH_ASSOC);
    } catch (\Throwable $e) {
        error_log("Landing Hero DB Error: " . $e->getMessage());
    }

    // 2. Fetch Projects ONCE (also powers Hero stats: totalProjects + yearsOfExp)
    try {
        $projStmt = $pdo->query("SELECT * FROM site_projects ORDER BY ID ASC");
        $projects = $projStmt->fetchAll(PDO::FETCH_ASSOC) ?: [];
        $totalProjects = count($projects);

        $earliestDate = null;
        foreach ($projects as $projRow) {
            $sd = trim((string)($projRow['Start_Date'] ?? ''));
            if ($sd !== '' && ($earliestDate === null || $sd < $earliestDate)) {
                $earliestDate = $sd;
            }
        }

        if ($earliestDate !== null) {
            try {
                $startDate = new DateTime($earliestDate);
                $today = new DateTime();
                $interval = $startDate->diff($today);
                $yearsOfExp = max(1, (int)$interval->y);
            } catch (\Throwable $e) {
                $yearsOfExp = 3;
            }
        }
    } catch (\Throwable $e) {
        $projects = [];
        $totalProjects = 0;
        error_log("Landing Projects DB Error: " . $e->getMessage());
    }

    // 3. Fetch Total Clients Count for Hero Stats
    try {
        $clientCountStmt = $pdo->query("SELECT COUNT(*) FROM clients");
        $totalClients = (int)$clientCountStmt->fetchColumn();
    } catch (\Throwable $e) {
        error_log("Landing Clients Count DB Error: " . $e->getMessage());
    }

    // 4. Fetch Services Data
    try {
        $catStmt = $pdo->query("SELECT * FROM service_categories ORDER BY display_order ASC");
        $categories = $catStmt->fetchAll(PDO::FETCH_ASSOC) ?: [];

        $svcStmt = $pdo->query("SELECT * FROM site_services ORDER BY category_id, display_order ASC");
        $allServices = $svcStmt->fetchAll(PDO::FETCH_ASSOC) ?: [];

        foreach ($categories as $cat) {
            $catId = $cat['id'];
            $cat['services'] = array_values(array_filter($allServices, fn($s) => (int)$s['category_id'] === (int)$catId));
            $finalStructure[] = $cat;
        }
    } catch (\Throwable $e) {
        $finalStructure = [];
        error_log("Landing Services DB Error: " . $e->getMessage());
    }

    // 5. Fetch Portfolio Section Title
    try {
        $settingsStmt = $pdo->prepare("SELECT setting_value FROM site_settings WHERE setting_key = 'projects_section_title'");
        $settingsStmt->execute();
        $titleResult = $settingsStmt->fetch(PDO::FETCH_ASSOC);
        $sectionTitle = $titleResult['setting_value'] ?? 'PORTFOLIO';
    } catch (\Throwable $e) {
        error_log("Landing Settings DB Error: " . $e->getMessage());
    }

    // 6. Fetch Gallery Images and merge into projects
    if (!empty($projects)) {
        try {
            $galStmt = $pdo->query("SELECT * FROM project_gallery");
            $galleryImages = $galStmt->fetchAll(PDO::FETCH_ASSOC) ?: [];
            $galleryMap = [];
            foreach ($galleryImages as $img) {
                $galleryMap[$img['project_id']][] = $img['Image_URL'];
            }
            foreach ($projects as &$p) {
                $p['gallery'] = $galleryMap[$p['ID']] ?? [];
            }
            unset($p);
        } catch (\Throwable $e) {
            error_log("Landing Gallery DB Error: " . $e->getMessage());
        }
    }

    // 7. Fetch Footer Links (reuse existing PDO connection)
    try {
        $footerLinks = $pdo->query("SELECT * FROM site_footer_links ORDER BY category DESC, order_index ASC")->fetchAll(PDO::FETCH_ASSOC) ?: [];
        foreach ($footerLinks as $fl) {
            $catKey = (string)($fl['category'] ?? 'CONTACT');
            $groupedFooter[$catKey][] = $fl;
        }
    } catch (\Throwable $e) {
        error_log("Landing Footer DB Error: " . $e->getMessage());
    }
} catch (\Throwable $e) {
    error_log("Landing Page DB Error: " . $e->getMessage());
}

if (empty($groupedFooter['CONTACT']) && empty($groupedFooter['SOCIAL'])) {
    $groupedFooter['CONTACT'][] = ['title' => 'Contact Us', 'url' => '#contact'];
    $groupedFooter['SOCIAL'][] = ['title' => 'LinkedIn', 'url' => '#'];
}

// Helper to fix URLs (handle environment prefixes and specific asset folders)
function fixUrl($url): string {
    if (!$url) return '';

    $url = trim((string)$url);

    // 1. Force HTTPS globally
    $url = str_replace('http://', 'https://', $url);

    // 2. Remove legacy subdirectories
    $url = str_replace(
        ['/algraphy/algraphybackend/', 'http://localhost/algraphy/', 'https://localhost/algraphy/'],
        ['/algraphybackend/', '', ''],
        $url
    );

    // 3. Fix specific GIF paths (Ensure they point to Assets/GIF/)
    $specificGifs = ['strategy.gif', 'design.gif', 'development.gif'];
    $baseName = basename(parse_url($url, PHP_URL_PATH) ?: $url);
    if (in_array($baseName, $specificGifs, true)) {
        $url = 'Assets/GIF/' . $baseName;
    }

    // 4. Final path normalization
    if (strpos($url, 'http') !== 0 && strpos($url, 'data:') !== 0) {
        $host = $_SERVER['HTTP_HOST'] ?? '';
        $isLocal = ($host === 'localhost' || $host === '127.0.0.1');
        $prefix = $isLocal ? '/algraphy/' : '/';
        $url = $prefix . ltrim($url, '/');
    }

    return $url;
}

/**
 * Idempotently injects/normalizes Cloudinary transformation parameters right after /upload/.
 * Leaves non-Cloudinary URLs untouched.
 */
function optimizeCloudinaryUrl(string $url, string $transforms = 'f_auto,q_auto,vc_auto,w_1280'): string {
    if ($url === '' || strpos($url, 'res.cloudinary.com') === false || strpos($url, '/upload/') === false) {
        return $url;
    }

    $parts = explode('/upload/', $url, 2);
    if (count($parts) !== 2) {
        return $url;
    }

    $prefix = $parts[0] . '/upload/';
    $rest = ltrim($parts[1], '/');

    // Strip any existing leading transformation segments (e.g., q_auto/, f_auto/, w_800/, q_auto,f_auto/)
    // Stops as soon as it reaches a version segment (v123456) or the public ID/filename.
    $txToken = '(?:f|q|w|h|c|g|b|e|l|u|o|r|x|y|z|a|t|vc|ac|br|du|so|eo|fps|fl|dn|dpr|ar|cs|dl|if|ki|pg|pr|sp|vs|af)_[a-zA-Z0-9._:+-]+';
    $segments = explode('/', $rest);
    while (count($segments) > 1) {
        $seg = $segments[0];
        if (preg_match('/^v\d+$/', $seg)) {
            break;
        }
        if (preg_match('/^' . $txToken . '(?:,' . $txToken . ')*$/i', $seg)) {
            array_shift($segments);
        } else {
            break;
        }
    }

    $cleanTransforms = trim($transforms, '/');
    return $prefix . $cleanTransforms . '/' . implode('/', $segments);
}

/**
 * Builds a JPEG poster URL from a Cloudinary video URL (first frame).
 */
function getCloudinaryVideoPoster(string $url): string {
    if ($url === '' || strpos($url, 'res.cloudinary.com') === false || strpos($url, '/video/upload/') === false) {
        return '';
    }

    $posterUrl = optimizeCloudinaryUrl($url, 'so_0,f_jpg,q_auto,w_1280');
    return (string)preg_replace('/\.(mp4|mov|webm|mkv|avi|m4v)(?=([?#]|$))/i', '.jpg', $posterUrl);
}

/**
 * Sanitizes inline SVG stored in DB so only safe vector elements/attributes render.
 */
function sanitizeSvg(?string $svg): string {
    $svg = trim((string)$svg);
    if ($svg === '' || stripos($svg, '<svg') === false) {
        return '';
    }

    if (class_exists('DOMDocument')) {
        $allowedTags = [
            'svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon',
            'defs', 'lineargradient', 'radialgradient', 'stop', 'clippath', 'title', 'desc'
        ];
        $dom = new DOMDocument();
        $prevUseErrors = libxml_use_internal_errors(true);
        $loaded = $dom->loadXML('<?xml encoding="UTF-8">' . $svg, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
        libxml_clear_errors();
        libxml_use_internal_errors($prevUseErrors);

        if ($loaded) {
            $root = $dom->getElementsByTagName('svg')->item(0);
            if ($root) {
                $cleanNode = function ($node) use (&$cleanNode, $allowedTags) {
                    if ($node->nodeType !== XML_ELEMENT_NODE) {
                        return;
                    }
                    $tag = strtolower($node->localName ?: $node->nodeName);
                    if (!in_array($tag, $allowedTags, true)) {
                        $node->parentNode?->removeChild($node);
                        return;
                    }
                    if ($node->hasAttributes()) {
                        $toRemove = [];
                        foreach ($node->attributes as $attr) {
                            $name = strtolower($attr->nodeName);
                            $val = trim($attr->nodeValue);
                            if (strpos($name, 'on') === 0) {
                                $toRemove[] = $attr->nodeName;
                            } elseif (($name === 'href' || $name === 'xlink:href') && preg_match('/^\s*(javascript|vbscript|data):/i', $val)) {
                                $toRemove[] = $attr->nodeName;
                            } elseif ($name === 'style' && preg_match('/(expression|javascript|url\s*\()/i', $val)) {
                                $toRemove[] = $attr->nodeName;
                            }
                        }
                        foreach ($toRemove as $attrName) {
                            $node->removeAttribute($attrName);
                        }
                    }
                    $children = [];
                    foreach ($node->childNodes as $child) {
                        $children[] = $child;
                    }
                    foreach ($children as $child) {
                        $cleanNode($child);
                    }
                };
                $cleanNode($root);
                return $dom->saveXML($root) ?: '';
            }
        }
    }

    // Fallback regex sanitizer if XML parsing fails
    $svg = (string)preg_replace('#<(script|foreignObject|iframe|object|embed)\b[^>]*>.*?</\1>#is', '', $svg);
    $svg = (string)preg_replace('#<(script|foreignObject|iframe|object|embed)\b[^>]*/?>#is', '', $svg);
    $svg = (string)preg_replace('/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s>]+)/i', '', $svg);
    $svg = (string)preg_replace('/\s+(?:xlink:)?href\s*=\s*(?:"\s*(?:javascript|vbscript|data):[^"]*"|\'\s*(?:javascript|vbscript|data):[^\']*\')/i', '', $svg);
    return $svg;
}

/**
 * Validates URLs for footer links (blocks javascript:/vbscript:/data:).
 */
function safeHref(string $url): string {
    $url = trim($url);
    if ($url === '' || $url === '#') {
        return '#';
    }
    if (preg_match('#^(https?://|mailto:|tel:|/(?!/)|\#)#i', $url)) {
        return $url;
    }
    return '#';
}

// Fallbacks if database is empty
$heroSubtitle = $hero['subtitle'] ?? 'STRATEGIC DESIGN STUDIO';
$heroTitle = $hero['title'] ?? 'WE CRAFT DIGITAL : EXPERIENCES.';
$rawBgVideo = fixUrl($hero['bg_video_url'] ?? 'Assets/video/heroVideo.mp4');
$rawSrVideo = fixUrl($hero['showreel_video_url'] ?? 'Assets/video/heroVideo.mp4');
$bgVideo = optimizeCloudinaryUrl($rawBgVideo, 'f_auto,q_auto,vc_auto,w_1280');
$srVideo = optimizeCloudinaryUrl($rawSrVideo, 'f_auto,q_auto,vc_auto,w_1280');
$heroPoster = getCloudinaryVideoPoster($rawBgVideo);

$rawFooterVideo = (getenv('VERCEL') === '1')
    ? "https://res.cloudinary.com/virgvitp/video/upload/q_auto/f_auto/v1776698698/j2rlhznnegi3jsfuz8hj.mp4"
    : fixUrl("Assets/video/white-on-black-topographical-map-clean.mp4");
$footerVideo = optimizeCloudinaryUrl($rawFooterVideo, 'f_auto,q_auto,vc_auto,w_1280');
$footerPoster = getCloudinaryVideoPoster($rawFooterVideo);

// Build public-safe project payload (strips Budget, client_id, and other internal fields)
$publicProjects = [];
foreach ($projects as $p) {
    $cleanGallery = [];
    if (!empty($p['gallery']) && is_array($p['gallery'])) {
        foreach ($p['gallery'] as $gImg) {
            $cleanGallery[] = optimizeCloudinaryUrl(fixUrl($gImg), 'f_auto,q_auto,w_800');
        }
    }
    $publicProjects[] = [
        'ID' => $p['ID'] ?? null,
        'Project_name' => $p['Project_name'] ?? '',
        'Description' => $p['Description'] ?? '',
        'Main_Image' => optimizeCloudinaryUrl(fixUrl($p['Main_Image'] ?: 'Assets/image/Aura.webp'), 'f_auto,q_auto,w_800'),
        'Key_Features' => $p['Key_Features'] ?? '[]',
        'Service_Category' => $p['Service_Category'] ?? '',
        'Start_Date' => $p['Start_Date'] ?? '',
        'End_Date' => $p['End_Date'] ?? '',
        'gallery' => $cleanGallery,
    ];
}

// Helper to safely escape hero title before converting : or newlines to <br>
function formatHeroTitle($text): string
{
    $decoded = htmlspecialchars_decode((string)$text, ENT_QUOTES);
    $escaped = htmlspecialchars($decoded, ENT_QUOTES, 'UTF-8');
    return str_replace([':', "\r\n", "\r", "\n"], '<br>', $escaped);
}
?>
<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>AlGraphy Studio | Digital Experience</title>
    <meta name="description" content="AlGraphy Studio is a strategic design and digital engineering studio crafting high-impact brand identities, web platforms, and digital experiences.">
    <link rel="canonical" href="https://al-graphy-website-two.vercel.app/">
    <link rel="icon" type="image/png" href="Assets/image/Logo_algraphy-White.png">
    <link rel="apple-touch-icon" href="Assets/image/Logo_algraphy-White.png">
    <meta property="og:title" content="AlGraphy Studio | Digital Experience">
    <meta property="og:description" content="Strategic design studio crafting bold brands, web platforms, and digital experiences.">
    <meta property="og:type" content="website">
    <meta property="og:url" content="https://al-graphy-website-two.vercel.app/">
    <meta property="og:image" content="https://al-graphy-website-two.vercel.app/Assets/image/Logo_algraphy-White.png">
    <meta property="og:site_name" content="AlGraphy Studio">
    <meta name="twitter:card" content="summary_large_image">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap" rel="stylesheet">
    <?php $assetVer = htmlspecialchars(substr((string)(getenv('VERCEL_GIT_COMMIT_SHA') ?: '20261223'), 0, 8), ENT_QUOTES, 'UTF-8'); ?>
    <link rel="stylesheet" href="css/style.css?v=<?php echo $assetVer; ?>">
    <link rel="stylesheet" href="css/cursor.css?v=<?php echo $assetVer; ?>">
</head>

<body>


    <div class="scroll-progress-bar"></div>

    <!-- ========== 2. LOADER: Dismissed immediately on DOMContentLoaded ========== -->
    <div id="loader" class="loader">
        <img src="Assets/image/Logo_algraphy-White.png" alt="AlGraphy Logo" width="120">
        <div class="loader-text">
            ALGRAPHY <span style="color: var(--primary);">Studio</span>
        </div>
    </div>

    <!-- ========== 3. MENU OVERLAY: Full-screen navigation ========== -->
    <div class="menu-overlay" id="main-menu-overlay" aria-hidden="true" inert>
        <div class="menu-links">
            <a href="#home">Home</a>
            <a href="#services">Services</a>
            <a href="#portfolio">Portfolio</a>
            <a href="#contact">Contact</a>
        </div>
        <div class="menu-auth-divider"></div>
        <div class="menu-auth-group">
            <!-- Shown for Guest -->
            <a href="auth" class="menu-auth-link" id="menuLoginBtn">Login / Signup</a>
            <!-- Shown for Logged users -->
            <a href="studio-panel" class="menu-auth-link hidden auth-user-only" id="menuDashboardBtn">Dashboard</a>
            <a href="studio-panel/profile" class="menu-auth-link hidden auth-user-only" id="menuProfileBtn">My Profile</a>
        </div>
    </div>

    <!-- ========== 4. NAVIGATION BAR ========== -->
    <nav class="nav-bar" aria-label="Primary navigation">
        <a href="#home" class="logo-container" style="text-decoration: none; color: inherit;">
            <img src="Assets/image/Logo_algraphy-White.png" alt="AlGraphy Logo" class="nav-logo" width="40" height="40">
            <div class="logo">AlGraphy Studio</div>
        </a>
        <div class="nav-actions">
            <!-- Guests: Login & Signup -->
            <a href="auth" class="nav-auth-btn login-btn auth-guest-only" id="guestLoginBtn">Login</a>
            <a href="auth#signup" class="nav-auth-btn signup-btn auth-guest-only" id="guestSignupBtn">Sign Up</a>

            <!-- Authorized: Dashboard & Profile -->
            <a href="studio-panel" class="nav-auth-btn auth-user-only hidden" id="userDashboardBtn">Dashboard</a>

            <a href="studio-panel/profile" id="userHeaderProfile" class="header-profile auth-user-only hidden" style="text-decoration: none;">
                <span id="userHeaderName">...</span>
                <img id="userHeaderAvatar" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='16' fill='%23222'/%3E%3C/svg%3E" alt="User Profile" width="32" height="32">
            </a>
        </div>
        <button type="button" class="menu-icon" aria-label="Toggle navigation menu" aria-expanded="false" aria-controls="main-menu-overlay">
            <span class="line"></span>
            <span class="line"></span>
        </button>
    </nav>

    <!-- ========== 5. HERO SECTION ========== -->
    <header id="home" class="hero-section">
        <video class="hero-bg-video" id="mainHeroVideo" autoplay loop muted playsinline webkit-playsinline disableRemotePlayback preload="auto"<?php if ($heroPoster !== ''): ?> poster="<?php echo htmlspecialchars($heroPoster, ENT_QUOTES, 'UTF-8'); ?>"<?php endif; ?>>
            <source src="<?php echo htmlspecialchars($bgVideo, ENT_QUOTES, 'UTF-8'); ?>" type="video/mp4">
        </video>
        <div class="container hero-container">
            <span class="hero-subtitle" id="heroSubtitleText"><?php echo htmlspecialchars($heroSubtitle, ENT_QUOTES, 'UTF-8'); ?></span>
            <h1 class="hero-title" id="heroTitleText"><?php echo formatHeroTitle($heroTitle); ?></h1>
            <button type="button" class="cta-button">
                <span class="play-icon"></span> Watch Showreel
            </button>

            <!-- Hero Stats -->
            <div class="hero-stats">
                <div class="stat-item">
                    <span class="stat-number" data-target="<?php echo (int)$totalProjects; ?>">0</span><span class="stat-suffix">+</span>
                    <span class="stat-label">Projects Delivered</span>
                </div>
                <div class="stat-divider"></div>
                <div class="stat-item">
                    <span class="stat-number" data-target="<?php echo (int)$yearsOfExp; ?>">0</span><span class="stat-suffix"> Years</span>
                    <span class="stat-label">Of Experience</span>
                </div>
                <div class="stat-divider"></div>
                <div class="stat-item">
                    <span class="stat-number" data-target="<?php echo (int)$totalClients; ?>">0</span><span class="stat-suffix">+</span>
                    <span class="stat-label">Happy Clients</span>
                </div>
            </div>

            <!-- Video Modal (Showreel Popup) -->
            <div class="video-modal" role="dialog" aria-modal="true" aria-label="Showreel video player">
                <div class="video-overlay"></div>
                <div class="video-container">
                    <button type="button" class="close-video" aria-label="Close video modal">×</button>
                    <video class="showreel-video" id="mainShowreelVideo" controls preload="none">
                        <source src="<?php echo htmlspecialchars($srVideo, ENT_QUOTES, 'UTF-8'); ?>" type="video/mp4">
                    </video>
                </div>
            </div>

        </div>
    </header>

    <main id="main-content">
    <!-- ========== 6. SERVICES SECTION (FULLY DYNAMIC) ========== -->
    <section id="services" class="services-section">
        <div class="container">
            <h2 class="sr-only">Services</h2>

            <!-- Dynamic Tabs -->
            <div class="services-tabs" role="tablist" aria-label="Service categories">
                <?php foreach ($finalStructure as $index => $cat): ?>
                    <button type="button" class="tab-btn <?php echo $index === 0 ? 'active' : ''; ?>"
                        role="tab"
                        aria-selected="<?php echo $index === 0 ? 'true' : 'false'; ?>"
                        data-tab="<?php echo htmlspecialchars((string)($cat['slug'] ?? ''), ENT_QUOTES, 'UTF-8'); ?>">
                        <?php echo htmlspecialchars((string)($cat['name'] ?? ''), ENT_QUOTES, 'UTF-8'); ?>
                    </button>
                <?php endforeach; ?>
            </div>

            <?php foreach ($finalStructure as $index => $cat): ?>
                <!-- <?php echo str_replace('-->', '', (string)($cat['name'] ?? '')); ?> Grid -->
                <div class="services-grid <?php echo $index === 0 ? 'active' : 'hidden'; ?>"
                    role="tabpanel"
                    id="tab-<?php echo htmlspecialchars((string)($cat['slug'] ?? ''), ENT_QUOTES, 'UTF-8'); ?>">

                    <?php foreach ($cat['services'] as $svc):
                        $svcImg = optimizeCloudinaryUrl(fixUrl($svc['image_url'] ?: 'Assets/GIF/strategy.gif'), 'f_auto,q_auto,w_800');
                        $safeSvg = sanitizeSvg($svc['icon_svg'] ?? '');
                        ?>
                        <!-- Card: <?php echo str_replace('-->', '', (string)($svc['Service_Name'] ?? '')); ?> -->
                        <div class="service-card">
                            <div class="card-image-bg"
                                data-bg="<?php echo htmlspecialchars($svcImg, ENT_QUOTES, 'UTF-8'); ?>">
                            </div>
                            <div class="card-icon" aria-hidden="true">
                                <?php if ($safeSvg !== ''): ?>
                                    <?php echo $safeSvg; ?>
                                <?php else: ?>
                                    <!-- Default Placeholder Icon -->
                                    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                        stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                                        <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
                                    </svg>
                                <?php endif; ?>
                            </div>
                            <div class="card-content">
                                <h3><?php echo htmlspecialchars((string)($svc['Service_Name'] ?? ''), ENT_QUOTES, 'UTF-8'); ?></h3>
                                <div class="card-meta">
                                    <span>From <?php echo htmlspecialchars((string)($svc['Base_Price'] ?? ''), ENT_QUOTES, 'UTF-8'); ?></span>
                                    <span class="dot">•</span>
                                    <span><?php echo htmlspecialchars((string)($svc['Delivery_Time'] ?? ''), ENT_QUOTES, 'UTF-8'); ?></span>
                                </div>
                                <p class="description"><?php echo htmlspecialchars((string)($svc['description'] ?? ''), ENT_QUOTES, 'UTF-8'); ?></p>

                                <ul class="card-includes">
                                    <?php
                                    $includes = json_decode($svc['Service_Includes'] ?? '[]', true);
                                    if (!is_array($includes))
                                        $includes = [];
                                    foreach ($includes as $item):
                                        if (trim((string)$item)):
                                            ?>
                                            <li><?php echo htmlspecialchars(trim((string)$item), ENT_QUOTES, 'UTF-8'); ?></li>
                                        <?php endif; endforeach; ?>
                                </ul>

                                <div class="card-tech">
                                    <?php
                                    $techs = json_decode($svc['Technology_Stack'] ?? '[]', true);
                                    if (!is_array($techs))
                                        $techs = [];
                                    foreach ($techs as $t):
                                        if (trim((string)$t)):
                                            ?>
                                            <span><?php echo htmlspecialchars(trim((string)$t), ENT_QUOTES, 'UTF-8'); ?></span>
                                        <?php endif; endforeach; ?>
                                </div>
                                <button type="button" class="card-contact-btn">LET'S TALK</button>
                            </div>
                        </div>
                    <?php endforeach; ?>
                </div>
            <?php endforeach; ?>
        </div>
    </section>

    <!-- ========== 7. PORTFOLIO SECTION ========== -->
    <section id="portfolio" class="portfolio-section">
        <div class="container">
            <h2 class="section-header"><?php echo htmlspecialchars((string)$sectionTitle, ENT_QUOTES, 'UTF-8'); ?></h2>

            <?php
            $i = 0;
            foreach ($projects as $proj):
                $i++;
                if ($i % 2 !== 0) {
                    $sideClass = 'magnetic-project-right';
                } else {
                    $sideClass = 'magnetic-project-left';
                }
                $projImg = optimizeCloudinaryUrl(fixUrl($proj['Main_Image'] ?: 'Assets/image/Aura.webp'), 'f_auto,q_auto,w_800');
                $projName = (string)($proj['Project_name'] ?? '');
                ?>
                <div class="project-item">
                    <svg class="project-rect-svg" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                        <rect class="project-rect" x="0" y="0" width="100%" height="100%" rx="50" ry="50" stroke="var(--primary)" stroke-width="2" />
                    </svg>
                    <div class="project-image">
                        <img src="<?php echo htmlspecialchars($projImg, ENT_QUOTES, 'UTF-8'); ?>"
                            alt="<?php echo htmlspecialchars($projName, ENT_QUOTES, 'UTF-8'); ?>"
                            loading="lazy" decoding="async"
                            style="width:100%;height:100%;object-fit:cover;display:block;">
                    </div>
                    <div class="project-text">
                        <div class="project-tags">
                            <span
                                class="project-tag"><?php echo htmlspecialchars((string)($proj['Service_Category'] ?? ''), ENT_QUOTES, 'UTF-8'); ?></span>
                        </div>
                        <h3><?php echo htmlspecialchars($projName, ENT_QUOTES, 'UTF-8'); ?></h3>
                        <p><?php echo htmlspecialchars((string)($proj['Description'] ?? ''), ENT_QUOTES, 'UTF-8'); ?></p>
                    </div>
                    <div class="<?php echo $sideClass; ?>">
                        <button type="button" class="magnetic-project-btn" data-project-id="<?php echo htmlspecialchars((string)($proj['ID'] ?? ''), ENT_QUOTES, 'UTF-8'); ?>">VIEW <br>
                            PROJECT</button>
                    </div>
                </div>
            <?php endforeach; ?>
        </div>
    </section>


    </main>

    <!-- ========== 8. FOOTER SECTION ========== -->
    <footer id="contact" class="footer-section">
        <!-- Background video (lazy loaded & played via IntersectionObserver) -->
        <video class="footer-bg-video" loop muted playsinline webkit-playsinline disableRemotePlayback preload="none"<?php if ($footerPoster !== ''): ?> poster="<?php echo htmlspecialchars($footerPoster, ENT_QUOTES, 'UTF-8'); ?>"<?php endif; ?> data-src="<?php echo htmlspecialchars($footerVideo, ENT_QUOTES, 'UTF-8'); ?>">
            <source data-src="<?php echo htmlspecialchars($footerVideo, ENT_QUOTES, 'UTF-8'); ?>" type="video/mp4">
        </video>

        <div class="container">
            <!-- CTA Area: Headline + Magnetic Button -->
            <div class="footer-content">
                <div class="footer-glass-bg"></div>
                <svg class="footer-rect-svg" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                    <rect class="footer-rect" x="-300" y="2" width="calc(100% + 130px)" height="calc(100% + 89px)"
                        rx="50" ry="50" stroke="var(--primary)" stroke-width="2" />
                </svg>
                <div class="footer-headline">
                    <h2>READY TO START <br> A PROJECT?</h2>
                </div>

                <div class="magnetic-wrap">
                    <button type="button" class="magnetic-btn">LET'S <br> TALK</button>
                </div>
            </div>

            <!-- Footer Bottom: Copyright + Links -->
            <div class="footer-bottom">
                <div class="logo-container">
                    <a href="#home" class="logo-container" style="text-decoration: none; color: inherit;">
                        <img loading="lazy" src="Assets/image/Logo_algraphy-White.png" alt="AlGraphy Logo"
                            class="nav-logo" width="40" height="40">
                        <div class="logo">© 2026 AlGraphy Studio</div>
                    </a>
                </div>
                <div class="footer-links-group">
                    <?php foreach ($groupedFooter as $cat => $links): ?>
                        <div class="footer-links-column">
                            <h3><?php echo htmlspecialchars((string)$cat, ENT_QUOTES, 'UTF-8'); ?></h3>
                            <?php foreach ($links as $link):
                                $rawUrl = trim((string)($link['url'] ?? ''));
                                $url = safeHref($rawUrl);
                                $isLink = ($url !== '#' && $rawUrl !== '');
                                ?>
                                <?php if ($isLink): ?>
                                    <a href="<?php echo htmlspecialchars($url, ENT_QUOTES, 'UTF-8'); ?>">
                                        <?php echo htmlspecialchars((string)($link['title'] ?? ''), ENT_QUOTES, 'UTF-8'); ?>
                                    </a>
                                <?php else: ?>
                                    <span class="footer-static-text">
                                        <?php echo htmlspecialchars((string)($link['title'] ?? ''), ENT_QUOTES, 'UTF-8'); ?>
                                    </span>
                                <?php endif; ?>
                            <?php endforeach; ?>
                        </div>
                    <?php endforeach; ?>
                </div>
            </div>
        </div>
    </footer>

    <!-- ========== 9. PROJECT DETAILS MODAL ========== -->
    <div class="project-modal" role="dialog" aria-modal="true" aria-label="Project details">
        <div class="project-overlay"></div>
        <button type="button" class="close-project" aria-label="Close project details">×</button>
        <div class="project-modal-container" data-lenis-prevent="true">
            <!-- Modal Content Layout -->
            <div class="project-modal-content" id="project-modal-content">
                <!-- Data will be injected here via JavaScript -->
            </div>
        </div>
    </div>

    <!-- ========== 10. CONTACT MODAL ========== -->
    <div class="contact-modal" role="dialog" aria-modal="true" aria-labelledby="contactModalTitle">
        <div class="contact-overlay"></div>
        <button type="button" class="close-contact" aria-label="Close contact form">×</button>
        <div class="contact-container">
            <h2 id="contactModalTitle">Start a Project</h2>
            <form class="contact-form">
                <div class="form-group">
                    <label for="name">Name</label>
                    <input type="text" id="name" name="name" required placeholder="Name" autocomplete="name">
                </div>
                <div class="form-group">
                    <label for="phone">Phone Number</label>
                    <input type="tel" id="phone" name="phone" required placeholder="Phone Number" autocomplete="tel">
                </div>
                <div class="form-group">
                    <label for="email">Email Address</label>
                    <input type="email" id="email" name="email" required placeholder="Email Address" autocomplete="email">
                </div>
                <!-- Date & Time Row -->
                <div class="form-row">
                    <div class="form-group">
                        <label for="date">Date</label>
                        <input type="date" id="date" name="date" required>
                    </div>
                    <div class="form-group">
                        <label for="time">Time</label>
                        <select id="time" name="time" aria-label="Preferred Time" required>
                            <option value="" disabled selected>Preferred Time</option>
                            <option value="Morning (9AM - 12PM)">Morning (9AM - 12PM)</option>
                            <option value="Evening (1PM - 5PM)">Evening (1PM - 5PM)</option>
                        </select>
                    </div>
                </div>
                <button type="submit" class="submit-btn" id="contact-submit-btn">SEND REQUEST</button>
            </form>
        </div>
    </div>

    <!-- ========== DYNAMIC GUIDING LINE (Hero to Portfolio) ========== -->
    <svg id="global-line-svg" aria-hidden="true">
        <path id="dynamic-path"></path>
    </svg>

    <!-- ========== CUSTOM ALERT MODAL ========== -->
    <div class="custom-alert-overlay" id="customAlertOverlay"></div>
    <div class="custom-alert" id="customAlert" role="alertdialog" aria-modal="true" aria-labelledby="customAlertTitle" aria-describedby="customAlertMessage">
        <span class="alert-icon" id="customAlertIcon" aria-hidden="true">
            <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <line x1="22" y1="2" x2="11" y2="13"></line>
                <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
            </svg>
        </span>
        <h2 id="customAlertTitle">Message Title</h2>
        <p id="customAlertMessage">Thank you for your message!</p>
        <button type="button" class="close-alert-btn" id="closeAlertBtn">Got it</button>
    </div>

    <!-- ========== SCRIPTS ========== -->
    <script defer src="js/config.js?v=<?php echo $assetVer; ?>"></script>
    <script defer src="js/api-service.js?v=<?php echo $assetVer; ?>"></script>
    <script defer src="js/utils.js?v=<?php echo $assetVer; ?>"></script>
    <script defer src="https://cdn.jsdelivr.net/gh/studio-freight/lenis@1.0.29/bundled/lenis.min.js"></script>
    <script defer src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.2/gsap.min.js"></script>
    <script defer src="js/ui-classes.js?v=<?php echo $assetVer; ?>"></script>
    <script>
        // Inject public-only database payload for JS Modal rendering (no Budget or client_id)
        window.algraphyProjects = <?php echo json_encode($publicProjects, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT); ?>;
    </script>
    <script defer src="js/script.js?v=<?php echo $assetVer; ?>"></script>

    <script defer src="js/cursor-loader.js?v=<?php echo $assetVer; ?>"></script>
</body>

</html>