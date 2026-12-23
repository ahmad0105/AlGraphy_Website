<?php

namespace AlGraphy\Controllers;
use Cloudinary\Cloudinary;

/**
 * AlGraphy Studio — Base Controller
 * 
 * Provides centralized logic for all child controllers, including
 * authentication checks, JSON response formatting, and input validation.
 */
abstract class BaseController 
{
    /**
     * Helper: Upload file to Cloudinary
     */
    protected function uploadToCloudinary(string $filePath, string $folder = 'algraphy'): ?string 
    {
        try {
            $config = require __DIR__ . '/../config.php';
            $cloudinary = new Cloudinary([
                'cloud' => [
                    'cloud_name' => $config['cloudinary']['cloud_name'],
                    'api_key'    => $config['cloudinary']['api_key'],
                    'api_secret' => $config['cloudinary']['api_secret'],
                ],
            ]);

            // Determine resource type (image or video)
            $finfo = new \finfo(FILEINFO_MIME_TYPE);
            $mimeType = (string)$finfo->file($filePath);
            $isVideo = strpos($mimeType, 'video') !== false;
            $isGif = $mimeType === 'image/gif';
            $resourceType = $isVideo ? 'video' : 'auto';

            $uploadOptions = [
                'folder' => $folder,
                'resource_type' => $resourceType,
            ];

            if ($isVideo) {
                // Async eager compression so the upload returns fast without blocking serverless timeout
                $uploadOptions['eager'] = [
                    [
                        'width' => 1280,
                        'crop' => 'limit',
                        'quality' => 'auto',
                        'video_codec' => 'auto',
                        'fetch_format' => 'auto',
                    ]
                ];
                $uploadOptions['eager_async'] = true;
            } elseif (!$isGif) {
                // Incoming lossless-quality compression for photos (never upscales, caps huge images at 1600px)
                $uploadOptions['transformation'] = [
                    [
                        'width' => 1600,
                        'crop' => 'limit',
                        'quality' => 'auto:good',
                    ]
                ];
            }

            $result = $cloudinary->uploadApi()->upload($filePath, $uploadOptions);
            $secureUrl = (string)($result['secure_url'] ?? '');
            if ($secureUrl === '') {
                return null;
            }

            // Inject automatic delivery optimization (WebP/AVIF for images, optimal codec/bitrate for videos)
            $deliveryTransforms = $isVideo ? 'f_auto,q_auto,vc_auto,w_1280' : 'f_auto,q_auto';
            return $this->optimizeCloudinaryDeliveryUrl($secureUrl, $deliveryTransforms);
        } catch (\Exception $e) {
            error_log("Cloudinary Upload Error: " . $e->getMessage());
            return null;
        }
    }

    /**
     * Idempotently injects Cloudinary delivery transformation tokens after /upload/.
     */
    protected function optimizeCloudinaryDeliveryUrl(string $url, string $transforms): string
    {
        if (strpos($url, 'res.cloudinary.com') === false || strpos($url, '/upload/') === false) {
            return $url;
        }
        $parts = explode('/upload/', $url, 2);
        if (count($parts) !== 2) {
            return $url;
        }
        $afterUpload = $parts[1];
        $firstSegment = explode('/', $afterUpload, 2)[0] ?? '';
        // Skip if transforms are already present right after /upload/
        if (preg_match('/^(?:(?:[a-z]{1,2}_[^,\/]+)(?:,(?:[a-z]{1,2}_[^,\/]+))*)$/', $firstSegment) && !preg_match('/^v\d+$/', $firstSegment)) {
            return $url;
        }
        return $parts[0] . '/upload/' . $transforms . '/' . $afterUpload;
    }

    /**
     * Standardized JSON response handler.
     * Centralizing this allows for global changes to response formats.
     */
    protected function sendJson(array $data, int $statusCode = 200): void 
    {
        // Recursively fix media URLs in the data array before sending (only on production)
        if (getenv('VERCEL') === '1') {
            $urlKeys = [
                'bg_video', 'bg_video_url', 'showreel_video', 'showreel_video_url',
                'image_url', 'Main_Image', 'Image_URL', 'profile_pic', 'profile_image'
            ];
            array_walk_recursive($data, function (&$item, $key) use ($urlKeys) {
                if (!is_string($item) || $item === '') {
                    return;
                }
                $isUrlField = in_array((string)$key, $urlKeys, true) || is_int($key);
                if (!$isUrlField) {
                    return;
                }
                if (
                    preg_match('#^https?://#i', $item) ||
                    preg_match('#^(Assets|algraphybackend|uploads)/\S#', $item)
                ) {
                    $item = $this->fixUrl($item);
                }
            });
        }

        header("Content-Type: application/json; charset=UTF-8");
        header("X-Content-Type-Options: nosniff");
        
        http_response_code($statusCode);
        $flags = JSON_UNESCAPED_UNICODE | (getenv('VERCEL') === '1' ? 0 : JSON_PRETTY_PRINT);
        echo json_encode($data, $flags);
        exit;
    }

    /**
     * Helper to fix URLs for production (HTTPS and path cleaning)
     */
    protected function fixUrl(string $url): string 
    {
        if (empty($url)) return '';
        
        // ONLY apply aggressive cleaning if we are on Vercel
        if (getenv('VERCEL') === '1') {
            $host = $_SERVER['HTTP_HOST'] ?? 'al-graphy-website-two.vercel.app';
            $baseFull = "https://{$host}";

            // 1. Force HTTPS globally
            $url = preg_replace('#^http://#i', 'https://', $url);
            
            // 2. Remove ANY occurrence of the local subdirectory
            $url = str_replace('/algraphy/', '/', $url);
            
            // 3. Handle relative database uploads (e.g. uploads/pic.png -> /algraphybackend/public/uploads/pic.png)
            if (strpos($url, 'uploads/') === 0) {
                $url = '/algraphybackend/public/uploads/' . substr($url, 8);
            }
            
            // 4. Clean up potential double slashes (except protocol)
            $url = preg_replace('/(?<!:)\/\//', '/', $url);
            
            // 5. Ensure it's an ABSOLUTE HTTPS URL to prevent frontend relative messing
            if (strpos($url, 'https://') !== 0) {
                $url = $baseFull . '/' . ltrim($url, '/');
            }
        }
        
        return $url;
    }

    /**
     * Ensures the request comes from an authenticated employee session.
     */
    protected function requireEmployeeAuth(): void
    {
        if (session_status() === PHP_SESSION_NONE) {
            session_start();
        }
        if (!isset($_SESSION['user_id'])) {
            $this->sendJson([
                "status" => "error",
                "error" => "Unauthorized access. Please login first.",
                "message" => "Unauthorized access. Please login first."
            ], 401);
        }
    }

    /**
     * Validates that a direct media URL is an HTTPS Cloudinary URL.
     */
    protected function isValidCloudinaryUrl(string $url): bool
    {
        $url = trim($url);
        if ($url === '' || !filter_var($url, FILTER_VALIDATE_URL)) {
            return false;
        }
        $parts = parse_url($url);
        if (!$parts) {
            return false;
        }
        $scheme = strtolower($parts['scheme'] ?? '');
        $host = strtolower($parts['host'] ?? '');
        return $scheme === 'https' && $host === 'res.cloudinary.com';
    }

    /**
     * Checks if a user is authenticated via session.
     * 
     * @return int|null User ID or null
     */
    protected function getAuthenticatedUserId(): ?int 
    {
        if (session_status() === PHP_SESSION_NONE) {
            session_start();
        }
        return $_SESSION['user_id'] ?? $_SESSION['client_id'] ?? null;
    }

    /**
     * Standardized error response.
     */
    protected function errorResponse(string $message, int $code = 400): void 
    {
        $this->sendJson([
            "status" => "error",
            "message" => $message
        ], $code);
    }
}
