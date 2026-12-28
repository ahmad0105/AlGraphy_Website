/**
 * AlGraphy Studio — Clients Management Logic
 */

const escapeClientHtml = (value) => {
    const str = value == null ? '' : String(value);
    const base = (typeof Utils !== 'undefined' && typeof Utils.escapeHTML === 'function')
        ? Utils.escapeHTML(str)
        : str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return base.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
};

window.fetchAndRenderClients = async function() {
    const container = document.getElementById('clients-admin-workspace');
    if (!container) return;

    container.innerHTML = '<div class="panel-loading-state"><i class="fa fa-spinner fa-spin"></i><p>Loading clients...</p></div>';

    try {
        const data = await APIService.fetchClients();
        
        if (data.status === 'success') {
            renderClientsAdmin(data.clients, container);
        } else {
            container.innerHTML = `<div class="panel-error-state">${escapeClientHtml(data.message || 'Failed to load clients.')}</div>`;
        }
    } catch (error) {
        console.error('Error fetching clients:', error);
        container.innerHTML = '<div class="panel-error-state">Failed to load clients.</div>';
    }
};

function renderClientsAdmin(clients, container) {
    container.innerHTML = '';
    
    if (clients.length === 0) {
        container.innerHTML = '<div class="panel-empty-state">No clients found. Click "Add Client" to start.</div>';
        return;
    }

    clients.forEach(client => {
        const card = document.createElement('div');
        card.className = 'client-admin-card';
        
        // Use the first letter of the company name as an avatar icon
        const firstLetter = client.Company_name ? client.Company_name.charAt(0).toUpperCase() : 'C';

        card.innerHTML = `
            <div class="client-preview-tile"><i class="fa fa-user-circle"></i></div>
            <div class="client-info">
                <h3>${escapeClientHtml(client.Company_name)}</h3>
                <p class="client-email"><i class="fa fa-envelope" style="margin-right:5px; color:var(--primary);"></i> ${escapeClientHtml(client.Contact_email || 'No email provided')}</p>
                <div class="card-actions">
                    <button class="edit-btn"><i class="fa fa-edit"></i> Edit</button>
                    <button class="delete-btn"><i class="fa fa-trash"></i></button>
                </div>
            </div>
        `;

        card.querySelector('.edit-btn').onclick = () => openEditClientModal(client);
        card.querySelector('.delete-btn').onclick = () => deleteClient(client.ID);
        
        container.appendChild(card);
    });
}

function syncClientModalBodyState() {
    const anyOpen = Array.from(document.querySelectorAll('.modal-overlay')).some(
        (m) => m.style.display === 'flex' || m.classList.contains('active')
    );
    document.body.classList.toggle('modal-open', anyOpen);
}

function openClientModal(modal) {
    if (!modal) return;
    modal.style.display = 'flex';
    document.body.classList.add('modal-open');
}

function closeClientModal(modal) {
    if (!modal) return;
    modal.style.display = 'none';
    syncClientModalBodyState();
}

function openEditClientModal(client) {
    const modal = document.getElementById('editClientModal');
    if (!modal) return;

    document.getElementById('editClientId').value = client.ID;
    document.getElementById('editClientNameInput').value = client.Company_name;
    document.getElementById('editClientEmailInput').value = client.Contact_email || '';

    const statusDiv = document.getElementById('clientUpdateStatus');
    if (statusDiv) statusDiv.innerText = '';
    
    openClientModal(modal);
}

/**
 * API Actions
 */

async function deleteClient(id) {
    if (!confirm('Are you absolutely sure? This will permanently remove this client.')) return;
    
    const formData = new FormData();
    formData.append('id', id);

    try {
        const res = await APIService.deleteClient(formData);
        if (res.status === 'success') {
            window.fetchAndRenderClients();
        } else {
            if (res.error === 'dependency_error') {
                alert("Restricted Action: \n\n" + res.message);
            } else {
                alert('An unexpected error occurred: ' + (res.message || res.error));
            }
        }
    } catch (err) {
        console.error('Delete failed:', err);
    }
}



document.getElementById('editClientForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const statusDiv = document.getElementById('clientUpdateStatus');

    submitBtn.innerText = 'Saving...';
    submitBtn.disabled = true;

    try {
        const res = await APIService.updateClient(formData);
        if (res.status === 'success') {
            statusDiv.style.color = '#00ff00';
            statusDiv.innerText = 'Client details updated!';
            setTimeout(() => {
                closeClientModal(document.getElementById('editClientModal'));
                statusDiv.innerText = '';
                submitBtn.innerText = 'SAVE CHANGES';
                submitBtn.disabled = false;
                window.fetchAndRenderClients();
            }, 1000);
        } else {
            submitBtn.innerText = 'SAVE CHANGES';
            submitBtn.disabled = false;
            alert('Error: ' + (res.message || res.error || 'Update failed.'));
        }
    } catch (err) {
        console.error('Update failed:', err);
        submitBtn.innerText = 'SAVE CHANGES';
        submitBtn.disabled = false;
    }
});

/**
 * UI Controls
 */
const editClientModalEl = document.getElementById('editClientModal');
const addClientModalEl = document.getElementById('addClientModal');
document.getElementById('closeClientModal')?.addEventListener('click', () => {
    closeClientModal(editClientModalEl);
});

document.getElementById('closeAddClientModal')?.addEventListener('click', () => {
    closeClientModal(addClientModalEl);
});

window.addEventListener('click', (e) => {
    if (e.target === editClientModalEl) closeClientModal(editClientModalEl);
    if (e.target === addClientModalEl) closeClientModal(addClientModalEl);
});
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        if (editClientModalEl && editClientModalEl.style.display === 'flex') closeClientModal(editClientModalEl);
        if (addClientModalEl && addClientModalEl.style.display === 'flex') closeClientModal(addClientModalEl);
    }
});

// Show Add Client Modal
document.getElementById('addNewClientBtn')?.addEventListener('click', () => {
    openClientModal(addClientModalEl);
    document.getElementById('addClientForm').reset();
    document.getElementById('addClientStatus').innerText = '';
});

// Handle Add Client Form Submission
document.getElementById('addClientForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const formData = new FormData(form);
    const statusDiv = document.getElementById('addClientStatus');
    const submitBtn = form.querySelector('button[type="submit"]');

    statusDiv.style.color = 'var(--primary)';
    statusDiv.innerText = 'Creating client...';
    submitBtn.disabled = true;

    try {
        const data = await APIService.addClient(formData);
        if (data.status === 'success') {
            statusDiv.style.color = '#00ff88';
            statusDiv.innerText = 'Client registered successfully!';
            setTimeout(() => {
                closeClientModal(addClientModalEl);
                submitBtn.disabled = false;
                window.fetchAndRenderClients();
            }, 1500);
        } else {
            throw new Error(data.message || data.error || 'Failed to add client');
        }
    } catch (err) {
        statusDiv.style.color = '#ff4d4d';
        statusDiv.innerText = err.message;
        submitBtn.disabled = false;
    }
});

document.addEventListener('DOMContentLoaded', async () => {
    const isAuthorized = window.algraphyAuthReady ? await window.algraphyAuthReady : Boolean(window.algraphyIsEmployee);
    if (!isAuthorized) return;
    window.fetchAndRenderClients();
    console.log("Clients Management Module: Active");
});
