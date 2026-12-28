/**
 * AlGraphy Studio — Services Management Logic
 * Handles fetching services, rendering admin cards, and updating via API.
 */

const escapeServiceHtml = (value) => {
    const str = value == null ? '' : String(value);
    const base = (typeof Utils !== 'undefined' && typeof Utils.escapeHTML === 'function')
        ? Utils.escapeHTML(str)
        : str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return base.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
};

const sanitizeServiceUrl = (url, fallback = '../Assets/GIF/strategy.gif') => {
    const str = url == null ? '' : String(url).trim();
    if (!str || /^(?:javascript|vbscript|data):/i.test(str)) return fallback;
    return str;
};

window.fetchAndRenderServices = async function() {
    const container = document.getElementById('services-admin-workspace') || document.getElementById('services-list-container');
    if (!container) return;

    container.innerHTML = '<div class="panel-loading-state"><i class="fa fa-spinner fa-spin"></i><p>Loading services...</p></div>';

    try {
        const data = await APIService.fetchServices();
        
        if (data.status === 'success') {
            renderServicesAdmin(data.categories || [], container);
        } else {
            container.innerHTML = `<div class="panel-error-state">${escapeServiceHtml(data.message || 'Failed to load services.')}</div>`;
        }
    } catch (error) {
        console.error('Error fetching services:', error);
        container.innerHTML = '<div class="panel-error-state">Failed to load services. Check server connection.</div>';
    }
};

function renderServicesAdmin(categories, container) {
    container.innerHTML = '';

    if (!categories || categories.length === 0) {
        container.innerHTML = '<div class="panel-empty-state">No service sections found. Click "Add Section" to create one.</div>';
        return;
    }
    
    categories.forEach(cat => {
        // Category Header with Edit Action
        const catHeader = document.createElement('div');
        catHeader.className = 'category-header-bar';
        catHeader.style.gridColumn = '1 / -1';
        catHeader.style.marginTop = '36px';

        catHeader.innerHTML = `
            <div class="cat-title-group">
                <h2 style="color: var(--primary);">
                    ${escapeServiceHtml(cat.name)} Section
                </h2>
                <span class="cat-badge">${cat.services ? cat.services.length : 0} services</span>
            </div>
            <div class="cat-actions">
                <button type="button" class="cat-btn-icon edit-cat-btn" title="Edit Section">
                    <i class="fa fa-edit"></i>
                </button>
                <button type="button" class="cat-btn-icon danger delete-cat-btn" title="Delete Section">
                    <i class="fa fa-trash"></i>
                </button>
                <button type="button" class="add-svc-btn add-service-btn" style="padding: 8px 14px; font-size: 0.78rem;">
                    <i class="fa fa-plus"></i> Add Service
                </button>
            </div>
        `;
        
        catHeader.querySelector('.edit-cat-btn').onclick = () => openEditCategoryModal(cat);
        catHeader.querySelector('.delete-cat-btn').onclick = () => handleDeleteCategory(cat.id, cat.name);
        catHeader.querySelector('.add-service-btn').onclick = () => openAddServiceModal(cat.id);
        container.appendChild(catHeader);

        const grid = document.createElement('div');
        grid.className = 'admin-services-grid';

        if (!cat.services || cat.services.length === 0) {
            grid.innerHTML = '<div class="panel-empty-state">No services in this section yet.</div>';
            container.appendChild(grid);
            return;
        }

        cat.services.forEach(svc => {
            const card = document.createElement('div');
            card.className = 'svc-admin-card'; // Matches Projects Design
            
            const imgPath = (typeof Utils !== 'undefined' && typeof Utils.resolveAssetUrl === 'function')
                ? Utils.resolveAssetUrl(svc.image_url, '../Assets/GIF/strategy.gif')
                : (svc.image_url || '../Assets/GIF/strategy.gif');

            const safeImg = escapeServiceHtml(sanitizeServiceUrl(imgPath));

            card.innerHTML = `
                <img src="${safeImg}" class="svc-preview" alt="${escapeServiceHtml(svc.Service_Name || '')}">
                <div class="svc-info">
                    <div class="svc-tags">SERVICE OFFERING</div>
                    <h3>${escapeServiceHtml(svc.Service_Name)}</h3>
                    <p class="svc-desc">${escapeServiceHtml(svc.description || 'Professional studio service tailored to your business needs.')}</p>
                    <div class="svc-meta">
                        <span><i class="fa fa-tag"></i> ${escapeServiceHtml(svc.Base_Price)}</span>
                        <span><i class="fa fa-clock"></i> ${escapeServiceHtml(svc.Delivery_Time)}</span>
                    </div>
                    <div class="card-actions">
                        <button type="button" class="edit-btn"><i class="fa fa-edit"></i> Adjust Details</button>
                        <button type="button" class="svc-delete-btn delete-btn" title="Remove Service"><i class="fa fa-trash"></i> Delete</button>
                    </div>
                </div>
            `;
 
            card.querySelector('.edit-btn').onclick = () => openEditServiceModal(svc);
            card.querySelector('.svc-delete-btn').onclick = () => handleDeleteService(svc.id, svc.Service_Name);
            grid.appendChild(card);
        });
 
        container.appendChild(grid);
    });
}

async function handleDeleteService(id, name) {
    if (!confirm(`Are you sure you want to PERMANENTLY delete the service: "${name}"?`)) return;

    try {
        const formData = new FormData();
        formData.append('id', id);

        const res = await APIService.deleteService(formData);
        if (res.status === 'success') {
            window.fetchAndRenderServices();
        } else {
            alert(res.message);
        }
    } catch (err) {
        console.error("Delete service failed:", err);
    }
}

function syncServiceModalBodyState() {
    const anyOpen = Array.from(document.querySelectorAll('.modal-overlay')).some(
        (m) => m.style.display === 'flex' || m.classList.contains('active')
    );
    document.body.classList.toggle('modal-open', anyOpen);
}

function openServiceModal(modal) {
    if (!modal) return;
    modal.style.display = 'flex';
    document.body.classList.add('modal-open');
}

function closeServiceModal(modal) {
    if (!modal) return;
    modal.style.display = 'none';
    syncServiceModalBodyState();
}

function openEditServiceModal(svc) {
    const modal = document.getElementById('editServiceModal');
    if (!modal) return;

    // Fill Form
    document.getElementById('editSvcId').value = svc.id;
    document.getElementById('editSvcTitleInput').value = svc.Service_Name || '';
    document.getElementById('editSvcPriceInput').value = svc.Base_Price || '';
    document.getElementById('editSvcDurationInput').value = svc.Delivery_Time || '';
    document.getElementById('editSvcDescInput').value = svc.description || '';
    
    // Safety check for optional fields expecting JSON
    let inc = [];
    try { inc = JSON.parse(svc.Service_Includes || '[]'); } catch(e){}
    let tech = [];
    try { tech = JSON.parse(svc.Technology_Stack || '[]'); } catch(e){}
    
    if(document.getElementById('editSvcIncludesInput')) 
        document.getElementById('editSvcIncludesInput').value = Array.isArray(inc) ? inc.join(', ') : '';
    if(document.getElementById('editSvcTechInput'))
        document.getElementById('editSvcTechInput').value = Array.isArray(tech) ? tech.join(', ') : '';

    const statusDiv = document.getElementById('svcUpdateStatus');
    if (statusDiv) statusDiv.innerText = '';

    openServiceModal(modal);
}

function openEditCategoryModal(cat) {
    const modal = document.getElementById('editCategoryModal');
    if (!modal) return;

    document.getElementById('editCatId').value = cat.id;
    document.getElementById('editCatNameInput').value = cat.name;

    const statusDiv = document.getElementById('catUpdateStatus');
    if (statusDiv) statusDiv.innerText = '';

    openServiceModal(modal);
}

// Form Submission
document.getElementById('editServiceForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const statusDiv = document.getElementById('svcUpdateStatus');
    
    submitBtn.innerText = 'Synchronizing...';
    submitBtn.disabled = true;

    try {
        const result = await APIService.updateService(formData);

        if (result.status === 'success') {
            if(statusDiv) {
                statusDiv.style.color = '#00ff00';
                statusDiv.innerText = 'Service Synced Successfully!';
            }
            setTimeout(() => {
                closeServiceModal(document.getElementById('editServiceModal'));
                submitBtn.innerText = 'Sync Changes';
                submitBtn.disabled = false;
                window.fetchAndRenderServices(); // Refresh list
            }, 1000);
        } else {
            submitBtn.innerText = 'Sync Changes';
            submitBtn.disabled = false;
            alert('Error: ' + (result.error || result.message || 'Unknown error'));
        }
    } catch (error) {
        console.error('Update failed:', error);
        submitBtn.innerText = 'Sync Changes';
        submitBtn.disabled = false;
        alert('An unexpected error occurred.');
    }
});

// Category Name Update Submission
document.getElementById('editCategoryForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const statusDiv = document.getElementById('catUpdateStatus');
    
    submitBtn.innerText = 'Updating...';
    submitBtn.disabled = true;

    try {
        const result = await APIService.updateCategory(formData);

        if (result.status === 'success') {
            if(statusDiv) {
                statusDiv.style.color = '#00ff00';
                statusDiv.innerText = 'Tab Renamed Successfully!';
            }
            setTimeout(() => {
                closeServiceModal(document.getElementById('editCategoryModal'));
                submitBtn.innerText = 'Update Tab Button';
                submitBtn.disabled = false;
                window.fetchAndRenderServices(); 
            }, 1000);
        } else {
            submitBtn.innerText = 'Update Tab Button';
            submitBtn.disabled = false;
            alert('Error: ' + (result.error || result.message || 'Unknown error'));
        }
    } catch (error) {
        console.error('Category failed:', error);
        submitBtn.innerText = 'Update Tab Button';
        submitBtn.disabled = false;
        alert('An unexpected error occurred.');
    }
});

// Modal Toggles (Close)
document.getElementById('closeEditModal')?.addEventListener('click', () => closeServiceModal(document.getElementById('editServiceModal')));
document.getElementById('closeCatModal')?.addEventListener('click', () => closeServiceModal(document.getElementById('editCategoryModal')));
document.getElementById('closeAddCatModal')?.addEventListener('click', () => closeServiceModal(document.getElementById('addCategoryModal')));
document.getElementById('closeAddSvcModal')?.addEventListener('click', () => closeServiceModal(document.getElementById('addServiceModal')));

// Modal Toggles (Open)
document.getElementById('addNewSectionBtn')?.addEventListener('click', () => {
    const statusDiv = document.getElementById('catAddStatus');
    if (statusDiv) statusDiv.innerText = '';
    openServiceModal(document.getElementById('addCategoryModal'));
});

function openAddServiceModal(categoryId) {
    const modal = document.getElementById('addServiceModal');
    if (!modal) return;

    const statusDiv = document.getElementById('svcAddStatus');
    if (statusDiv) statusDiv.innerText = '';
    document.getElementById('addSvcCatId').value = categoryId;
    openServiceModal(modal);
}

// Backdrop click & Escape key close for all 4 service modals
const serviceModalIds = ['editServiceModal', 'editCategoryModal', 'addCategoryModal', 'addServiceModal'];
window.addEventListener('click', (e) => {
    serviceModalIds.forEach(id => {
        const m = document.getElementById(id);
        if (m && e.target === m) closeServiceModal(m);
    });
});
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        serviceModalIds.forEach(id => {
            const m = document.getElementById(id);
            if (m && m.style.display === 'flex') closeServiceModal(m);
        });
    }
});

// Handle Add Service Submission
document.getElementById('addServiceForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const statusDiv = document.getElementById('svcAddStatus');
    
    submitBtn.innerText = 'Deploying...';
    submitBtn.disabled = true;

    try {
        const result = await APIService.addService(formData);

        if (result.status === 'success') {
            if(statusDiv) {
                statusDiv.style.color = '#00ff00';
                statusDiv.innerText = 'Service Successfully Deployed!';
            }
            setTimeout(() => {
                closeServiceModal(document.getElementById('addServiceModal'));
                e.target.reset();
                submitBtn.innerText = 'Deploy Service';
                submitBtn.disabled = false;
                window.fetchAndRenderServices(); 
            }, 1000);
        } else {
            submitBtn.innerText = 'Deploy Service';
            submitBtn.disabled = false;
            alert('Error: ' + (result.error || result.message || 'Unknown error'));
        }
    } catch (error) {
        console.error('Add Service failed:', error);
        submitBtn.innerText = 'Deploy Service';
        submitBtn.disabled = false;
        alert('An unexpected error occurred.');
    }
});

// Handle Delete Category
async function handleDeleteCategory(id, name) {
    if (!confirm(`CAUTION: Are you sure you want to delete the "${name}" section? This will permanently remove all services within this category as well.`)) return;

    try {
        const formData = new FormData();
        formData.append('id', id);
        const res = await APIService.deleteCategory(formData);
        if (res.status === 'success') {
            window.fetchAndRenderServices();
        } else {
            alert(res.message);
        }
    } catch (err) {
        console.error("Delete category failed:", err);
    }
}

// Handle Add Category Submission
document.getElementById('addCategoryForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const statusDiv = document.getElementById('catAddStatus');
    
    submitBtn.innerText = 'Establishing Pillar...';
    submitBtn.disabled = true;

    try {
        const result = await APIService.addCategory(formData);

        if (result.status === 'success') {
            if(statusDiv) {
                statusDiv.style.color = '#00ff00';
                statusDiv.innerText = 'New Pillar Established!';
            }
            setTimeout(() => {
                closeServiceModal(document.getElementById('addCategoryModal'));
                e.target.reset();
                submitBtn.innerText = 'Establish New Pillar';
                submitBtn.disabled = false;
                window.fetchAndRenderServices(); 
            }, 1000);
        } else {
            submitBtn.innerText = 'Establish New Pillar';
            submitBtn.disabled = false;
            alert('Error: ' + (result.error || result.message || 'Unknown error'));
        }
    } catch (error) {
        console.error('Add Category failed:', error);
        submitBtn.innerText = 'Establish New Pillar';
        submitBtn.disabled = false;
        alert('An unexpected error occurred.');
    }
});

/**
 * Page Initialization Orchestrator
 */
document.addEventListener('DOMContentLoaded', async () => {
    const isAuthorized = window.algraphyAuthReady ? await window.algraphyAuthReady : Boolean(window.algraphyIsEmployee);
    if (!isAuthorized) return;

    // 1. Initial Data Pull from API
    window.fetchAndRenderServices();

    // 2. Status/Logging (Optional)
    console.log("Services Management Module: Online");
});
