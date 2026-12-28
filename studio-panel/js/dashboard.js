/**
 * AlGraphy Studio — Dashboard Handler
 * 
 * TABLE OF CONTENTS:
 * 1. Lifecycle & Property Initialization
 * 2. Event Binding (Sidebar Navigation)
 * 3. Remote Data Fetching (User Identity)
 * 4. Application Initialization Bootstrapper
 * 
 * @class DashboardHandler
 */

const escapeDashboardHtml = (value) => {
    const str = value == null ? '' : String(value);
    const base = (typeof Utils !== 'undefined' && typeof Utils.escapeHTML === 'function')
        ? Utils.escapeHTML(str)
        : str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return base.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
};

const sanitizeDashboardUrl = (url, fallback = '') => {
    const str = url == null ? '' : String(url).trim();
    if (!str) return fallback;
    if (/^(?:javascript|vbscript|data):/i.test(str)) return fallback;
    return str;
};

class DashboardHandler {
    /**
     * 1. Lifecycle & Property Initialization
     * Maps essential UI components to the class instance.
     */
    constructor() {
        this.userRoleElement = document.getElementById("headerUserRole");
        this.avatarImg = document.getElementById("profileAvatar");

        this.init();
    }

    init() {
        this.fetchDashboardData();
    }

    /**
     * Remote Data Fetching
     * Synchronizes the dashboard header with real user data from the API.
     */
    async fetchDashboardData() {
        try {
            if (!window.algraphyAuthPromise) {
                window.algraphyAuthPromise = APIService.getProfile();
            }
            const data = await window.algraphyAuthPromise;

            if (data && data.status === 'success' && data.user) {
                const isEmployee = typeof data.user.role === 'string' && data.user.role.trim().length > 0;
                if (!isEmployee) {
                    window.location.replace("profile");
                    return;
                }

                // Update all name fields (Header and Sidebar)
                const nameElements = document.querySelectorAll(".displayUserName");
                nameElements.forEach(el => el.innerText = data.user.full_name);

                if (this.userRoleElement && data.user.role) {
                    this.userRoleElement.innerText = data.user.role;
                }

                // Update avatar if provided
                if (this.avatarImg && data.user.profile_image) {
                    const resolvedAvatar = (typeof Utils !== 'undefined' && typeof Utils.resolveAssetUrl === 'function')
                        ? Utils.resolveAssetUrl(data.user.profile_image, '../Assets/image/default_avatar.png')
                        : data.user.profile_image;
                    this.avatarImg.src = sanitizeDashboardUrl(resolvedAvatar, '../Assets/image/default_avatar.png');
                }

                // Fetch Recent Studio Projects (Mosaic)
                this.renderRecentActivities();

                // Fetch and Render Service Categories
                this.renderServiceCategories();

                // Fetch and Render Recent Talent
                this.renderRecentTalent();

                // Project Radar (Stats)
                this.renderProjectStats();

                // Fetch and Render Recent Inquiries (Leads)
                this.renderRecentInquiries();
            } else {
                try { localStorage.removeItem('algraphy_logged_in'); } catch (e) {}
                window.location.replace("../auth");
            }
        } catch (error) {
            console.error("Critical Dashboard Failure: Unable to fetch user identity.", error);
            try { localStorage.removeItem('algraphy_logged_in'); } catch (e) {}
            window.location.replace("../auth");
        }
    }

    /**
     * Project stats and animated Progress Radar
     */
    async renderProjectStats() {
        const circle = document.querySelector(".active-calories-container .circle");
        const percentText = document.getElementById("projectProgressPercent");
        const todayText = document.getElementById("statToday");
        const weekText = document.getElementById("statWeek");
        const monthText = document.getElementById("statMonth");

        if (!circle) return;

        try {
            const res = await APIService.fetchProjectStats();
            if (res.status === 'success' && res.stats) {
                const s = res.stats;
                
                if (todayText) todayText.innerText = s.today;
                if (weekText) weekText.innerText = s.week;
                if (monthText) monthText.innerText = s.month;

                const end = s.percentage;
                if (window.gsap) {
                    const duration = 1.8; // Cinematic duration
                    const animation = { val: 0 };
                    gsap.to(animation, {
                        val: end,
                        duration: duration,
                        ease: "power2.out",
                        onUpdate: () => {
                            const current = Math.round(animation.val);
                            circle.style.setProperty('--i', `${current}%`);
                            if (percentText) percentText.innerHTML = `${current}<small>%</small>`;
                        }
                    });
                } else {
                    const current = Math.round(end);
                    circle.style.setProperty('--i', `${current}%`);
                    if (percentText) percentText.innerHTML = `${current}<small>%</small>`;
                }
            }
        } catch (err) {
            console.error("Radar Sync Failed:", err);
        }
    }

    /**
     * Render Service Categories in the Weekly Schedule area
     */
    async renderServiceCategories() {
        const listContainer = document.getElementById("serviceCategoriesList");
        if (!listContainer) return;

        try {
            const data = await APIService.fetchServices();
            if (data.status === 'success' && data.categories) {
                listContainer.innerHTML = ''; // Clear loader

                if (data.categories.length === 0) {
                    listContainer.innerHTML = '<div class="panel-empty-state">No service categories yet.</div>';
                    return;
                }

                data.categories.forEach(cat => {
                    const itemHtml = `
                        <div class="day-and-activity">
                            <div class="day">
                                <i class="fa fa-layer-group" style="font-size: 1.5rem; color: var(--primary);"></i>
                            </div>
                            <div class="activity">
                                <h2>${escapeDashboardHtml(cat.name)}</h2>
                            </div>
                            <button class="btn" onclick="window.location.href='services_manage'">Details</button>
                        </div>
                    `;
                    listContainer.insertAdjacentHTML('beforeend', itemHtml);
                });
            } else {
                listContainer.innerHTML = '<div class="panel-error-state">Unable to load service categories.</div>';
            }
        } catch (err) {
            console.error("Failed to load service categories:", err);
            listContainer.innerHTML = '<div class="panel-error-state">Unable to load service categories.</div>';
        }
    }

    /**
     * Render Latest 5 Employees in the Talent section
     */
    async renderRecentTalent() {
        const talentContainer = document.getElementById("recentEmployeesList");
        if (!talentContainer) return;

        try {
            const data = await APIService.fetchEmployees();
            if (data.status === 'success' && data.employees) {
                talentContainer.innerHTML = ''; // Clear onboarding text

                if (data.employees.length === 0) {
                    talentContainer.innerHTML = '<div style="padding: 14px; color: var(--text-muted); font-size: 0.88rem;">No team members found.</div>';
                    return;
                }

                // Limit to 5
                const latestFive = data.employees.slice(0, 5);
                
                latestFive.forEach(emp => {
                    const cloudDefault = 'https://res.cloudinary.com/virgvitp/image/upload/f_auto,q_auto,w_96,h_96,c_fill,g_face/v1776688393/izxyozx3bjl3tmeoh4np.jpg';
                    const localFallback = '../Assets/image/default_avatar.png';
                    const rawAvatar = emp.profile_pic || cloudDefault;
                    const avatarPath = (typeof Utils !== 'undefined' && typeof Utils.resolveAssetUrl === 'function')
                        ? Utils.resolveAssetUrl(rawAvatar, localFallback)
                        : rawAvatar;
                    
                    const safeAvatar = escapeDashboardHtml(sanitizeDashboardUrl(avatarPath, localFallback));
                    const safeFallback = escapeDashboardHtml(localFallback);
                    const safeName = escapeDashboardHtml(emp.Full_name);
                    const safeRole = escapeDashboardHtml(emp.Role);

                    const itemHtml = `
                        <div class="best-item">
                            <img src="${safeAvatar}" 
                                 alt="${safeName}" 
                                 onerror="this.onerror=null; this.src='${safeFallback}';">
                            <div class="talent-info">
                                <h2>${safeName}</h2>
                                <p>${safeRole}</p>
                            </div>
                        </div>
                    `;
                    talentContainer.insertAdjacentHTML('beforeend', itemHtml);
                });
            } else {
                talentContainer.innerHTML = '<div style="padding: 14px; color: var(--text-muted); font-size: 0.88rem;">Unable to load team roster right now.</div>';
            }
        } catch (err) {
            console.error("Failed to load talent pool:", err);
            talentContainer.innerHTML = '<div style="padding: 14px; color: var(--text-muted); font-size: 0.88rem;">Unable to load team roster right now.</div>';
        }
    }

    /**
     * Recent Activities - Fetches last 6 projects and renders them into the mosaic.
     */
    async renderRecentActivities() {
        const activityContainer = document.querySelector(".activity-container");
        if (!activityContainer) return;

        try {
            const res = await APIService.fetchRecentProjects();
            if (res.status === 'success' && res.projects) {
                // Clear existing static placeholders
                activityContainer.innerHTML = '';

                if (res.projects.length === 0) {
                    activityContainer.innerHTML = '<div class="panel-empty-state">No recent projects yet.</div>';
                    return;
                }

                res.projects.forEach((proj, index) => {
                    const imgPath = (typeof Utils !== 'undefined' && typeof Utils.resolveAssetUrl === 'function')
                        ? Utils.resolveAssetUrl(proj.Main_Image, '../Assets/image/Aura.webp')
                        : (proj.Main_Image || '../Assets/image/Aura.webp');
                    
                    const safeImg = escapeDashboardHtml(sanitizeDashboardUrl(imgPath, '../Assets/image/Aura.webp'));
                    const safeProjName = escapeDashboardHtml(proj.Project_name);
                    const containerClass = `img-${['one','two','three','four','five','six'][index] || 'one'}`;

                    const itemHtml = `
                        <div class="image-container ${containerClass}">
                            <img loading="lazy" src="${safeImg}" alt="${safeProjName}" style="width:100%; height:100%; object-fit:cover;" onerror="this.onerror=null; this.src='../Assets/image/Aura.webp';" />
                            <div class="overlay"><h3>${safeProjName}</h3></div>
                        </div>
                    `;
                    activityContainer.insertAdjacentHTML('beforeend', itemHtml);
                });
            } else {
                activityContainer.innerHTML = '<div class="panel-error-state">Unable to load recent projects.</div>';
            }
        } catch (error) {
            console.error("Failed to render recent activities:", error);
            activityContainer.innerHTML = '<div class="panel-error-state">Unable to load recent projects.</div>';
        }
    }

    /**
     * Recent Inquiries - Fetches from potential_clients and renders cards.
     */
    async renderRecentInquiries() {
        const listContainer = document.getElementById("leadsActivityList");
        if (!listContainer) return;

        try {
            const data = await APIService.fetchLeads();
            if (data.status === 'success' && data.leads) {
                listContainer.innerHTML = '';

                if (data.leads.length === 0) {
                    listContainer.innerHTML = '<div class="panel-empty-state">No recent inquiries yet.</div>';
                    return;
                }

                // Show latest 4 leads
                const latestLeads = data.leads.slice(0, 4);

                latestLeads.forEach(lead => {
                    const initial = lead.Client_Name ? lead.Client_Name.charAt(0).toUpperCase() : '?';
                    const date = lead.Created_At
                        ? ((typeof Utils !== 'undefined' && typeof Utils.formatDateSafe === 'function')
                            ? Utils.formatDateSafe(lead.Created_At)
                            : new Date(lead.Created_At).toLocaleDateString())
                        : 'New';

                    const itemHtml = `
                        <div class="card">
                            <div class="card-user-info">
                                <div class="lead-avatar">${escapeDashboardHtml(initial)}</div>
                                <h2>${escapeDashboardHtml(lead.Client_Name)}</h2>
                            </div>
                            <p>${escapeDashboardHtml(lead.Email_Address || 'No email provided')}</p>
                            <div class="lead-meta">
                                <span><i class="fa fa-phone"></i> ${escapeDashboardHtml(lead.Phone_Number || 'N/A')}</span>
                                <span>${escapeDashboardHtml(date)}</span>
                            </div>
                        </div>
                    `;
                    listContainer.insertAdjacentHTML('beforeend', itemHtml);
                });
            } else {
                listContainer.innerHTML = '<div class="panel-error-state">Unable to load recent inquiries.</div>';
            }
        } catch (err) {
            console.error("Failed to load inquiries:", err);
            listContainer.innerHTML = '<div class="panel-error-state">Unable to load recent inquiries.</div>';
        }
    }
}

/**
 * 4. Application Initialization Bootstrapper
 * Ensures the script runs only after the DOM is fully interactive.
 */
document.addEventListener("DOMContentLoaded", () => {
    const dashboardApp = new DashboardHandler();
});
