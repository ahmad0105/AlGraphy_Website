/**
 * AlGraphy Studio — Projects Management Logic
 * Orchestrates portfolio CRUD operations and section synchronization.
 */

const escapeProjectHtml = (value) => {
    const str = value == null ? '' : String(value);
    const base = (typeof Utils !== 'undefined' && typeof Utils.escapeHTML === 'function')
        ? Utils.escapeHTML(str)
        : str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return base.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
};

const sanitizeProjectUrl = (url, fallback = '../Assets/image/Aura.webp') => {
    const str = url == null ? '' : String(url).trim();
    if (!str || /^(?:javascript|vbscript|data):/i.test(str)) return fallback;
    return str;
};

let allClients = [];

window.fetchAndRenderProjects = async function () {
    const container = document.getElementById('projects-admin-workspace');
    if (!container) return;

    container.innerHTML = '<div class="panel-loading-state"><i class="fa fa-spinner fa-spin"></i><p>Loading project ecosystem...</p></div>';

    try {
        const [projData, clientData] = await Promise.all([
            APIService.fetchProjects(),
            APIService.fetchClients()
        ]);

        if (projData.status === 'success') {
            if (projData.settings) {
                document.getElementById('projHeaderTitle').value = projData.settings.projects_section_title || '';
            }

            // Store clients for dropdowns
            allClients = clientData.clients || [];
            populateClientDropdown();

            renderProjectsAdmin(projData.projects || [], container);
        } else {
            container.innerHTML = `<div class="panel-error-state">${escapeProjectHtml(projData.message || 'Failed to load project ecosystem.')}</div>`;
        }
    } catch (error) {
        console.error('Error fetching data:', error);
        container.innerHTML = '<div class="panel-error-state">Failed to load project ecosystem.</div>';
    }
};

function populateClientDropdown() {
    const dropdown = document.getElementById('editProjClientInput');
    if (!dropdown) return;

    dropdown.innerHTML = '<option value="">Select Client...</option>';
    allClients.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.ID;
        opt.innerText = c.Company_name;
        dropdown.appendChild(opt);
    });
}

function renderProjectsAdmin(projects, container) {
    container.innerHTML = '';

    if (projects.length === 0) {
        container.innerHTML = '<div class="panel-empty-state">No deployments found.</div>';
        return;
    }

    projects.forEach((proj, index) => {
        const card = document.createElement('div');
        card.className = 'proj-admin-card';

        const imgPath = (typeof Utils !== 'undefined' && typeof Utils.resolveAssetUrl === 'function')
            ? Utils.resolveAssetUrl(proj.Main_Image, '../Assets/image/Aura.webp')
            : (proj.Main_Image || '../Assets/image/Aura.webp');

        const budgetStr = proj.Budget ? `$${parseFloat(proj.Budget).toLocaleString()}` : '-';
        const safeImg = escapeProjectHtml(sanitizeProjectUrl(imgPath));
        const statusValue = proj.Status || 'Planning';
        const statusClass = `status-${String(statusValue).toLowerCase().replace(/[^a-z0-9_-]/g, '')}`;

        card.innerHTML = `
            <img src="${safeImg}" class="proj-preview" alt="${escapeProjectHtml(proj.Project_name || '')}" onerror="this.onerror=null; this.src='../Assets/image/Aura.webp';">
            <div class="proj-info">
                <div class="proj-card-top">
                   <span class="proj-tags">#${index + 1} | ${escapeProjectHtml(proj.Service_Category || 'General')}</span>
                   <span class="proj-status-tag ${statusClass}">${escapeProjectHtml(statusValue)}</span>
                </div>
                <h3>${escapeProjectHtml(proj.Project_name || 'Untitled Project')}</h3>
                <p class="proj-desc">${escapeProjectHtml(proj.Description || 'No overview provided.')}</p>
                
                <div class="proj-meta-row">
                    <span><i class="fa fa-wallet"></i> ${escapeProjectHtml(budgetStr)}</span>
                    <span><i class="fa fa-calendar-alt"></i> ${escapeProjectHtml(proj.Start_Date || 'N/A')}</span>
                </div>

                <div class="card-actions">
                    <button type="button" class="edit-btn"><i class="fa fa-edit"></i> Edit Architecture</button>
                    <button type="button" class="delete-btn"><i class="fa fa-trash"></i></button>
                </div>
            </div>
        `;

        card.querySelector('.edit-btn').onclick = () => openEditProjectModal(proj);
        card.querySelector('.delete-btn').onclick = () => deleteProject(proj.ID);

        container.appendChild(card);
    });
}

function closeEditProjectModal() {
    const modal = document.getElementById('editProjectModal');
    if (modal) modal.style.display = 'none';
    const anyOpen = Array.from(document.querySelectorAll('.modal-overlay')).some(
        (m) => m.style.display === 'flex' || m.classList.contains('active')
    );
    document.body.classList.toggle('modal-open', anyOpen);
}

function openEditProjectModal(proj = null) {
    const modal = document.getElementById('editProjectModal');
    if (!modal) return;

    const modalTitle = modal.querySelector('h2, h3');
    const form = document.getElementById('editProjectForm');
    form.reset();

    if (proj) {
        // Edit Mode
        if (modalTitle) modalTitle.innerText = "Edit Project Architecture";
        document.getElementById('editProjId').value = proj.ID;
        document.getElementById('editProjTitleInput').value = proj.Project_name || '';
        document.getElementById('editProjTagsInput').value = proj.Service_Category || '';
        document.getElementById('editProjDescInput').value = proj.Description || '';
        document.getElementById('editProjBudgetInput').value = proj.Budget || '';
        document.getElementById('editProjStatusInput').value = proj.Status || 'Planning';
        document.getElementById('editProjClientInput').value = proj.client_id || '';
        document.getElementById('editProjStartInput').value = proj.Start_Date || '';
        document.getElementById('editProjEndInput').value = proj.End_Date || '';

        let featuresArray = [];
        try {
            featuresArray = typeof proj.Key_Features === 'string' ? JSON.parse(proj.Key_Features) : (proj.Key_Features || []);
            if (!Array.isArray(featuresArray)) featuresArray = [];
        } catch (e) { }

        if (document.getElementById('editProjFeaturesInput')) {
            document.getElementById('editProjFeaturesInput').value = featuresArray.join(', ');
        }
    } else {
        // Add Mode
        if (modalTitle) modalTitle.innerText = "Initiate New Project";
        document.getElementById('editProjId').value = '';
    }

    // Clear status message
    const statusDiv = document.getElementById('projUpdateStatus');
    if (statusDiv) statusDiv.innerText = '';

    modal.style.display = 'flex';
    document.body.classList.add('modal-open');
}

/**
 * API Actions
 */

async function deleteProject(id) {
    if (!confirm('Are you absolutely sure? This will permanently remove this project from your portfolio.')) return;

    const formData = new FormData();
    formData.append('id', id);

    try {
        const res = await APIService.deleteProject(formData);
        if (res.status === 'success') {
            window.fetchAndRenderProjects();
        } else {
            alert('Failed to delete: ' + res.message);
        }
    } catch (err) {
        console.error('Delete failed:', err);
    }
}

document.getElementById('addNewProjectBtn')?.addEventListener('click', () => {
    openEditProjectModal(null); // Open empty modal for adding
});

document.getElementById('editProjectForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const projId = formData.get('id');
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const statusDiv = document.getElementById('projUpdateStatus');

    submitBtn.innerText = 'Synchronizing Architecture...';
    submitBtn.disabled = true;

    try {
        let res;
        if (projId) {
            // Update existing
            res = await APIService.updateProject(formData);
        } else {
            // Create new
            res = await APIService.addProject(formData);
        }

        if (res.status === 'success') {
            statusDiv.style.color = '#00ff00';
            statusDiv.innerText = projId ? 'Project synchronized!' : 'New project registered!';
            setTimeout(() => {
                closeEditProjectModal();
                submitBtn.innerText = 'SAVE PROJECT ARCHITECTURE';
                submitBtn.disabled = false;
                window.fetchAndRenderProjects();
            }, 1000);
        } else {
            statusDiv.style.color = 'red';
            statusDiv.innerText = 'Error: ' + res.message;
            submitBtn.innerText = 'SAVE PROJECT ARCHITECTURE';
            submitBtn.disabled = false;
        }
    } catch (err) {
        console.error('Operation failed:', err);
        submitBtn.innerText = 'SAVE PROJECT ARCHITECTURE';
        submitBtn.disabled = false;
    }
});

document.getElementById('projectHeaderForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const submitBtn = e.target.querySelector('button[type="submit"]');

    submitBtn.innerText = 'Syncing...';
    submitBtn.disabled = true;

    try {
        const res = await APIService.updateProjectSettings(formData);
        if (res.status === 'success') {
            alert('Section headings updated successfully!');
        }
    } catch (err) {
        console.error('Header update failed:', err);
    } finally {
        submitBtn.innerHTML = '<i class="fa fa-sync-alt"></i> SYNC';
        submitBtn.disabled = false;
    }
});

/**
 * UI Controls
 */
const editProjectModalEl = document.getElementById('editProjectModal');
document.getElementById('closeProjModal')?.addEventListener('click', () => {
    closeEditProjectModal();
});
window.addEventListener('click', (e) => {
    if (e.target === editProjectModalEl) closeEditProjectModal();
});
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && editProjectModalEl && editProjectModalEl.style.display === 'flex') {
        closeEditProjectModal();
    }
});

document.addEventListener('DOMContentLoaded', async () => {
    const isAuthorized = window.algraphyAuthReady ? await window.algraphyAuthReady : Boolean(window.algraphyIsEmployee);
    if (!isAuthorized) return;
    window.fetchAndRenderProjects();
    console.log("Projects Management Module: Active");
});
