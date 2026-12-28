/**
 * AlGraphy Studio — Instant Unified Sidebar Loader
 *
 * Renders the sidebar synchronously from a single source of truth (zero fetch latency,
 * zero layout flash) and keeps role visibility synced with the server-verified session.
 */

const SIDEBAR_ROLE_HINT_KEY = 'algraphy_is_employee';

const SIDEBAR_TEMPLATE = `
<!-- Mobile Topbar (visible <= 900px) -->
<header class="mobile-panel-header">
    <button type="button" class="mobile-menu-toggle" id="mobileMenuToggle" aria-label="Open navigation menu"
        aria-expanded="false" aria-controls="panelSidebar">
        <i class="fa-solid fa-bars" aria-hidden="true"></i>
    </button>
    <a href="../" class="mobile-brand-link">
        <img class="mobile-brand-logo" src="../Assets/image/Logo_algraphy-White.png" alt="AlGraphy" width="32"
            height="32" />
        <span>AlGraphy Studio</span>
    </a>
</header>

<!-- Mobile Drawer Backdrop -->
<div class="sidebar-backdrop" id="sidebarBackdrop"></div>

<!-- Side Navigation (Dynamic Component) -->
<nav class="main-menu" id="panelSidebar" aria-label="Studio navigation">
    <div class="sidebar-brand-row">
        <a href="../" class="logo-link">
            <img class="logo" src="../Assets/image/Logo_algraphy-White.png" alt="AlGraphy" width="44" height="44" />
            <span class="brand-name">AlGraphy</span>
        </a>
        <button type="button" class="mobile-menu-close" id="mobileMenuClose" aria-label="Close navigation menu">
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
        </button>
    </div>

    <ul class="nav-list">
        <li class="nav-item" data-page="index">
            <b></b><b></b>
            <a href="./">
                <i class="fa fa-home nav-icon" aria-hidden="true"></i>
                <span class="nav-text">Dashboard</span>
            </a>
        </li>
        <li class="nav-item" data-page="profile">
            <b></b><b></b>
            <a href="profile">
                <i class="fa fa-user nav-icon" aria-hidden="true"></i>
                <span class="nav-text">Profile</span>
            </a>
        </li>
        <li class="nav-item" data-page="hero_manage">
            <b></b><b></b>
            <a href="hero_manage">
                <i class="fa-solid fa-square-caret-up nav-icon" aria-hidden="true"></i>
                <span class="nav-text">Hero section</span>
            </a>
        </li>
        <li class="nav-item" data-page="services_manage">
            <b></b><b></b>
            <a href="services_manage">
                <i class="fa fa-minus-square nav-icon" aria-hidden="true"></i>
                <span class="nav-text">Services section</span>
            </a>
        </li>
        <li class="nav-item" data-page="projects_manage">
            <b></b><b></b>
            <a href="projects_manage">
                <i class="fa fa-list nav-icon" aria-hidden="true"></i>
                <span class="nav-text">Projects</span>
            </a>
        </li>
        <li class="nav-item" data-page="inquiry_manage">
            <b></b><b></b>
            <a href="inquiry_manage">
                <i class="fa fa-envelope-open-text nav-icon" aria-hidden="true"></i>
                <span class="nav-text">Inquiry</span>
            </a>
        </li>
        <li class="nav-item" data-page="clients_manage">
            <b></b><b></b>
            <a href="clients_manage">
                <i class="fa fa-building nav-icon" aria-hidden="true"></i>
                <span class="nav-text">Client</span>
            </a>
        </li>
        <li class="nav-item" data-page="employees_manage">
            <b></b><b></b>
            <a href="employees_manage">
                <i class="fa fa-users nav-icon" aria-hidden="true"></i>
                <span class="nav-text">Employees</span>
            </a>
        </li>
        <li class="nav-item" data-page="stats_manage">
            <b></b><b></b>
            <a href="stats_manage">
                <i class="fa fa-chart-line nav-icon" aria-hidden="true"></i>
                <span class="nav-text">Stats</span>
            </a>
        </li>
    </ul>

    <ul class="logout-list">
        <li class="nav-item sidebar-logout">
            <b></b><b></b>
            <button type="button" id="logoutBtn" class="nav-btn-link">
                <i class="fa fa-sign-out-alt nav-icon" aria-hidden="true"></i>
                <span class="nav-text">Log out</span>
            </button>
        </li>
    </ul>
</nav>`;

document.addEventListener("DOMContentLoaded", () => {
    const placeholder = document.getElementById('sidebar-placeholder');
    let authState = { resolved: false, isEmployee: false };

    function getCurrentPanelPage() {
        const path = window.location.pathname;
        let page = path.split("/").filter(Boolean).pop();

        // If we are at /studio-panel/ or /studio-panel, default to 'index'
        if (!page || page === 'index.html' || page === 'studio-panel') return 'index';
        return page.replace(/\.html$/i, '');
    }

    function isEmployeeUser(user) {
        return Boolean(user && typeof user.role === 'string' && user.role.trim().length > 0);
    }

    function readRoleHint() {
        try {
            return sessionStorage.getItem(SIDEBAR_ROLE_HINT_KEY) === '1';
        } catch (err) {
            return false;
        }
    }

    function writeRoleHint(isEmployee) {
        try {
            sessionStorage.setItem(SIDEBAR_ROLE_HINT_KEY, isEmployee ? '1' : '0');
        } catch (err) {
            // Ignore storage access errors
        }
    }

    function clearLoginFlag() {
        try {
            localStorage.removeItem('algraphy_logged_in');
            sessionStorage.removeItem(SIDEBAR_ROLE_HINT_KEY);
        } catch (err) {
            // Ignore storage access errors (e.g. private browsing)
        }
    }

    function applyRoleUI(isEmployee) {
        const navItems = document.querySelectorAll('.nav-item[data-page]');
        navItems.forEach(item => {
            const target = item.getAttribute('data-page');
            if (!isEmployee && target !== 'profile') {
                item.classList.add('hidden');
            } else {
                item.classList.remove('hidden');
            }
        });

        const employeeOnlySections = document.querySelectorAll('[data-role="employee-only"]');
        employeeOnlySections.forEach(el => {
            if (isEmployee) {
                el.classList.remove('hidden');
            } else {
                el.classList.add('hidden');
            }
        });
    }

    async function enforceAuthAndRole() {
        if (typeof APIService === 'undefined' || typeof APIService.getProfile !== 'function') {
            clearLoginFlag();
            window.location.replace("../auth");
            return;
        }

        try {
            if (!window.algraphyAuthPromise) {
                window.algraphyAuthPromise = APIService.getProfile();
            }
            const data = await window.algraphyAuthPromise;

            if (!data || data.status !== 'success' || !data.user) {
                clearLoginFlag();
                window.location.replace("../auth");
                return;
            }

            const isEmployee = isEmployeeUser(data.user);
            const currentPage = getCurrentPanelPage();

            window.algraphyCurrentUser = data.user;
            window.algraphyIsEmployee = isEmployee;
            authState = { resolved: true, isEmployee };
            writeRoleHint(isEmployee);

            // Clients (no user.role) may only access profile
            if (!isEmployee && currentPage !== 'profile') {
                window.location.replace("profile");
                return;
            }

            applyRoleUI(isEmployee);
        } catch (err) {
            console.error("Auth guard failed:", err);
            clearLoginFlag();
            window.location.replace("../auth");
        }
    }

    // 1. Inject sidebar synchronously (0ms, zero fetch RTT, zero flash)
    if (placeholder) {
        placeholder.innerHTML = SIDEBAR_TEMPLATE;
        // Avoid flicker between panel navigations using session role hint; server guard always confirms
        applyRoleUI(readRoleHint());
        highlightActivePage();
        bindLogoutEvent();
        bindMobileDrawer();
    }

    // 2. Enforce authoritative server-side auth & role on every /studio-panel/* page
    window.algraphyAuthReady = enforceAuthAndRole().then(() => Boolean(authState.resolved && authState.isEmployee));

    /**
     * Mobile slide-out drawer behavior (<= 900px).
     */
    function bindMobileDrawer() {
        const toggleBtn = document.getElementById('mobileMenuToggle');
        const closeBtn = document.getElementById('mobileMenuClose');
        const sidebar = document.getElementById('panelSidebar');
        const backdrop = document.getElementById('sidebarBackdrop');

        if (!sidebar || !toggleBtn || !backdrop) return;

        function setDrawerOpen(open) {
            sidebar.classList.toggle('drawer-open', open);
            backdrop.classList.toggle('active', open);
            toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
            document.body.classList.toggle('drawer-locked', open);
        }

        toggleBtn.addEventListener('click', () => {
            const isOpen = sidebar.classList.contains('drawer-open');
            setDrawerOpen(!isOpen);
        });

        if (closeBtn) {
            closeBtn.addEventListener('click', () => setDrawerOpen(false));
        }

        backdrop.addEventListener('click', () => setDrawerOpen(false));

        sidebar.querySelectorAll('.nav-item a').forEach(link => {
            link.addEventListener('click', () => setDrawerOpen(false));
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && sidebar.classList.contains('drawer-open')) {
                setDrawerOpen(false);
            }
        });

        const desktopMq = window.matchMedia('(min-width: 901px)');
        const handleDesktopChange = (e) => {
            if (e.matches) setDrawerOpen(false);
        };
        if (desktopMq.addEventListener) {
            desktopMq.addEventListener('change', handleDesktopChange);
        } else if (desktopMq.addListener) {
            desktopMq.addListener(handleDesktopChange);
        }
    }

    /**
     * Detect current filename and match it with sidebar data-page attributes.
     */
    function highlightActivePage() {
        const page = getCurrentPanelPage();

        const navItems = document.querySelectorAll('.nav-item[data-page]');
        navItems.forEach(item => {
            if (item.getAttribute('data-page') === page) {
                item.classList.add('active');
            } else {
                item.classList.remove('active');
            }
        });
    }

    /**
     * Logic for session termination.
     */
    function bindLogoutEvent() {
        const logoutBtn = document.getElementById("logoutBtn");
        if (logoutBtn) {
            logoutBtn.addEventListener("click", async (e) => {
                e.preventDefault();
                clearLoginFlag();
                try {
                    // APIService is assumed to be globally available in the host HTML
                    if (typeof APIService !== 'undefined') {
                        await APIService.logout();
                    }
                } catch (err) {
                    console.error("Logout error:", err);
                } finally {
                    window.location.href = "../auth";
                }
            });
        }
    }
});
