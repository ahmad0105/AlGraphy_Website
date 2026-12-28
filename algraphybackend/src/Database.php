<?php
declare(strict_types=1);

namespace AlGraphy;

/**
 * AlGraphy Studio — Database Connection Handler
 * 
 * TABLE OF CONTENTS:
 * 1. Namespace & Dependencies
 * 2. Class Definition & Properties
 * 3. Constructor (PHP 8 Property Promotion)
 * 4. Connection Logic (PDO)
 * 
 * @package AlGraphy
 */

use PDO;
use PDOException;

class Database
{
    // 2. Class Definition & Properties
    private ?PDO $pdo = null;
    
    /**
     * 3. Constructor (PHP 8 Property Promotion)
     * Passes credentials directly to the object upon instantiation.
     */
    public function __construct(
        private string $host,
        private string $dbname,
        private string $user,
        private string $password,
        private int $port = 3306
    ) {}

    /**
     * 4. Connection Logic (PDO)
     * Establishes a singleton connection to the MySQL database.
     * 
     * @return PDO
     */
    public function connect(): PDO
    {
        // Return existing connection if available (Singleton Pattern)
        if ($this->pdo !== null) {
            return $this->pdo;
        }

        try {
            $dsn = "mysql:host={$this->host};port={$this->port};dbname={$this->dbname};charset=utf8mb4";
            
            $options = [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,        // Enable exceptions for errors
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,   // Fetch as associative array
                PDO::ATTR_EMULATE_PREPARES => false,                // Use real prepared statements
            ];

            // Enable SSL/TLS for Cloud Databases (like TiDB Cloud / Aiven) - Version-safe check for PHP 8.5+
            if ($this->port !== 3306) {
                $sslCaConst = defined('Pdo\Mysql::ATTR_SSL_CA')
                    ? \Pdo\Mysql::ATTR_SSL_CA
                    : (defined('PDO::MYSQL_ATTR_SSL_CA') ? PDO::MYSQL_ATTR_SSL_CA : 1009);
                $sslVerifyConst = defined('Pdo\Mysql::ATTR_SSL_VERIFY_SERVER_CERT') 
                    ? \Pdo\Mysql::ATTR_SSL_VERIFY_SERVER_CERT 
                    : (defined('PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT') ? PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT : 1014);

                $caPaths = [];
                $envCa = getenv('DB_SSL_CA');
                if ($envCa !== false && trim($envCa) !== '') {
                    $caPaths[] = trim($envCa);
                }
                $caPaths = array_merge($caPaths, [
                    '/etc/ssl/certs/ca-certificates.crt',
                    '/etc/pki/tls/certs/ca-bundle.crt',
                    '/etc/ssl/cert.pem',
                ]);
                $caFound = false;
                foreach ($caPaths as $caPath) {
                    if (file_exists($caPath)) {
                        $options[$sslCaConst] = $caPath;
                        $caFound = true;
                        break;
                    }
                }
                if (!$caFound) {
                    error_log("Database SSL Warning: No CA bundle found; TLS server certificate verification is disabled. Set DB_SSL_CA to a valid CA file path.");
                }
                $options[$sslVerifyConst] = $caFound;
            }

            $this->pdo = new PDO($dsn, $this->user, $this->password, $options);
            
            return $this->pdo;
        } catch (PDOException $e) {
            // Log the detailed error internally and let callers handle the failure
            error_log("Database Connection Error: " . $e->getMessage());
            throw $e;
        }
    }
}
