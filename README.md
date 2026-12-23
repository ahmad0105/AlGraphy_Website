# AlGraphy Studio
**By Ahmad Al Hashmi**

AlGraphy Studio is a digital design agency platform featuring a cinematic SSR landing page, a role-protected administrative suite (`studio-panel`), and a custom OOP PHP 8.x API backend deployed on Vercel with TiDB Cloud (MySQL-compatible) and Cloudinary media optimization.

- **Production:** https://al-graphy-website-two.vercel.app

## Architecture Overview

1. **Frontend (Landing Page — `index.php`)**: Server-side rendered PHP with GSAP animations, Lenis smooth scroll, Edge caching (`s-maxage=60, stale-while-revalidate=300`), lazy-loaded media/GIFs, and Safari/iOS-safe ambient video autoplay.
2. **Admin Suite (`studio-panel/`)**: Role-gated workspace for managing Hero content, Projects, Services, Clients, Employees, Inquiries, Studio Analytics, Profile, and Footer links (with client vs. employee separation).
3. **Backend (`algraphybackend/`)**: PSR-4 compliant PHP 8.x API engine (`ApiController`, `AuthController`, `ClientAuthController`, `BaseController`) with lazy DB-backed sessions on Vercel, explicit CORS allowlist, input/upload validation, and `bcrypt` password hashing.
4. **Database & Media**:
   - **TiDB Cloud Serverless (`eu-central-1` / Frankfurt)** co-located with **Vercel Functions (`fra1`)**.
   - **Cloudinary** hybrid upload & automatic compression (`f_auto,q_auto` for images/GIFs; `f_auto,q_auto,vc_auto,w_1280` + async eager optimization for videos).

## Project Structure

- `index.php`: SSR landing page (with Edge caching, SEO meta/OG tags, and Cloudinary URL optimizer).
- `auth.html`: Unified login/signup portal for employees and clients.
- `api/core.php` & `api/main.php`: Vercel Serverless PHP entrypoints (`vercel-php@0.8.0`).
- `studio-panel/`: Admin dashboard HTML, CSS, and JS modules.
- `algraphybackend/`: Backend source (`src/`), public API front controller (`public/index.php`), and `Database.php` (TLS/CA-verified PDO).
- `database/`: Unified SQL schema (`Database of the website Algraphy.sql`) and index migrations (`database/migrations/`).
- `Assets/`, `css/`, `js/`: Static assets, styles, and UI/animation scripts.
- `vercel.json`, `.vercelignore`, `robots.txt`, `favicon.svg`: Production routing, caching, region (`fra1`), and SEO configuration.

## Environment Variables

Configure these in `.env` (local) and in **Vercel → Settings → Environment Variables** (never commit secrets):

| Variable | Description |
| :--- | :--- |
| `DB_HOST` | MySQL / TiDB Cloud host |
| `DB_PORT` | Database port (`3306` local, `4000` TiDB Cloud) |
| `DB_NAME` | Database name (`landing_page`) |
| `DB_USER` | Database username |
| `DB_PASS` | Database password |
| `CLOUDINARY_NAME` | Cloudinary cloud name |
| `CLOUDINARY_KEY` | Cloudinary API key |
| `CLOUDINARY_SECRET` | Cloudinary API secret |
| `APP_ORIGIN` | *(Optional)* Extra allowed CORS origin |
| `DB_SSL_CA` | *(Optional)* Custom CA bundle path for TLS database connections |

## Setup

### Local Development (XAMPP / Apache, PHP 8.x+)
1. Import `database/Database of the website Algraphy.sql` into MySQL (`landing_page`).
2. Copy `.env.example` to `.env` and fill in your database and Cloudinary credentials.
3. Install backend Composer dependencies if needed (`composer install` inside `algraphybackend/`).
4. Open `http://localhost/algraphy/`.

### Production Deployment (Vercel + TiDB Cloud)
1. Provision a **TiDB Cloud Serverless (Starter)** database and run:
   - `database/Database of the website Algraphy.sql`
   - `database/migrations/20261223_add_indexes.sql`
2. Set the environment variables above in Vercel Project Settings.
3. Push to `main` — Vercel automatically deploys using `vercel.json` (`regions: ["fra1"]`, `vercel-php@0.8.0`).
4. Immediately change default seed employee passwords and restrict any unsigned Cloudinary upload presets.

## Security Notes

- All administrative API routes enforce employee session auth (`401` when unauthenticated), and `/api/employees/data` excludes password hashes.
- `CORS` uses an explicit origin allowlist; `session_regenerate_id(true)` runs on login.
- Public read-only APIs avoid unnecessary sessions (`no-store`, no `Set-Cookie`), and dynamic HTML output is escaped against XSS.
- Keep `CLOUDINARY_SECRET` and `DB_PASS` strictly in environment variables.

## Performance Highlights

- Vercel `fra1` co-located with TiDB Cloud `eu-central-1` (Frankfurt).
- Eliminated soft-404 catch-all routing (real `404` for missing paths, proper `robots.txt` and `favicon.svg`).
- Automatic lossless-quality Cloudinary compression on upload + `preload="none"` / `IntersectionObserver` for below-the-fold videos + hover-lazy loading for service GIFs.
- Long-lived `Cache-Control` headers for `/Assets/*`, `/css/*`, and `/js/*`.

---
© 2026 AlGraphy Studio. All rights reserved.
