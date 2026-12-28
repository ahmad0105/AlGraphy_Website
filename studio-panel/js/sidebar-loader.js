/**
 * AlGraphy Studio — Dynamic Sidebar Loader
 * 
 * This script fetches the centralized sidebar component and injects it into the page.
 * It also automatically handles the 'active' state based on the current URL.
 */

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

    function clearLoginFlag() {
        try {
            localStorage.removeItem('algraphy_logged_in');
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

    // Enforce auth & role on every /studio-panel/* page
    window.algraphyAuthReady = enforceAuthAndRole().then(() => Boolean(authState.resolved && authState.isEmployee));

    if (!placeholder) return;

    // 1. Fetch the sidebar component (Relative path)
    fetch('components/sidebar.html')
        .then(response => response.text())
        .then(html => {
            placeholder.innerHTML = html;

            // Default-hide admin links until employee role is verified
            applyRoleUI(authState.resolved && authState.isEmployee);

            // 2. Highlight Active Page
            highlightActivePage();

            // 3. Re-bind Logout Event (since the button was just added to DOM)
            bindLogoutEvent();

            // 4. Bind Mobile Drawer Toggle & Close Handlers
            bindMobileDrawer();
        })
        .catch(err => console.error("Critical: Sidebar failed to load.", err));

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
