/**
 * AlGraphy Studio — Inquiry Management Logic
 */

const escapeInquiryHtml = (value) => {
    const str = value == null ? '' : String(value);
    const base = (typeof Utils !== 'undefined' && typeof Utils.escapeHTML === 'function')
        ? Utils.escapeHTML(str)
        : str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return base.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
};

let allLeads = []; // Global store for filtering

window.fetchAndRenderLeads = async function() {
    const container = document.getElementById('leads-admin-workspace');
    if (!container) return;

    container.innerHTML = '<div class="panel-loading-state"><i class="fa fa-spinner fa-spin"></i><p>Loading inquiries...</p></div>';

    try {
        const data = await APIService.fetchLeads();
        
        if (data.status === 'success') {
            allLeads = data.leads || [];
            renderLeads(allLeads, container);
        } else {
            container.innerHTML = `<div class="panel-error-state">${escapeInquiryHtml(data.message || 'Failed to load inquiries.')}</div>`;
        }
    } catch (error) {
        console.error('Error fetching leads:', error);
        container.innerHTML = '<div class="panel-error-state">Failed to load inquiries.</div>';
    }
};

// Search Filter Logic
document.getElementById('leadSearchInput')?.addEventListener('input', (e) => {
    const term = e.target.value.toLowerCase();
    const container = document.getElementById('leads-admin-workspace');
    
    const filtered = allLeads.filter(lead => 
        (lead.Client_Name || '').toLowerCase().includes(term) || 
        (lead.Email_Address && lead.Email_Address.toLowerCase().includes(term)) ||
        (lead.status && lead.status.toLowerCase().includes(term))
    );
    
    renderLeads(filtered, container);
});

function renderLeads(leads, container) {
    container.innerHTML = '';
    
    if (leads.length === 0) {
        container.innerHTML = '<div class="panel-empty-state">No inquiries found.</div>';
        return;
    }

    leads.forEach(lead => {
        const card = document.createElement('div');
        card.className = 'lead-admin-card';

        const statusValue = lead.status || 'Pending';
        const statusClass = `status-${String(statusValue).toLowerCase().replace(/[^a-z0-9_-]/g, '')}`;
        const submittedDate = lead.Created_At
            ? ((typeof Utils !== 'undefined' && typeof Utils.formatDateSafe === 'function')
                ? Utils.formatDateSafe(lead.Created_At, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
                : new Date(lead.Created_At).toLocaleString())
            : 'N/A';

        card.innerHTML = `
            <div class="lead-status-banner ${statusClass}">${escapeInquiryHtml(statusValue)}</div>
            <div class="lead-info">
                <h3>${escapeInquiryHtml(lead.Client_Name)}</h3>
                <div class="lead-detail"><i class="fa fa-envelope"></i> ${escapeInquiryHtml(lead.Email_Address)}</div>
                <div class="lead-detail"><i class="fa fa-phone"></i> ${escapeInquiryHtml(lead.Phone_Number)}</div>
                <div class="lead-detail"><i class="fa fa-calendar-check"></i> ${escapeInquiryHtml(lead.Appointment_Date || 'Flexible Date')}</div>
                <div class="lead-detail"><i class="fa fa-clock"></i> ${escapeInquiryHtml(lead.Preferred_Time || 'Flexible Time')}</div>
                <div class="lead-detail"><i class="fa fa-clock-rotate-left"></i> Submitted: ${escapeInquiryHtml(submittedDate)}</div>
            </div>

            <div class="card-actions">
                ${statusValue === 'Pending'
                    ? `<button class="action-btn contacted-btn" type="button"><i class="fa fa-phone-flip"></i> MARK AS CONTACTED</button>`
                    : `<button class="action-btn pending-btn" type="button"><i class="fa fa-undo"></i> REVERT TO PENDING</button>`
                }
            </div>
        `;

        const actionBtn = card.querySelector('.action-btn');
        if (actionBtn) {
            const nextStatus = statusValue === 'Pending' ? 'Contacted' : 'Pending';
            actionBtn.addEventListener('click', () => updateLeadStatus(lead.ID, nextStatus));
        }

        container.appendChild(card);
    });
}

window.updateLeadStatus = async function(id, status) {
    const formData = new FormData();
    formData.append('id', id);
    formData.append('status', status);

    try {
        const res = await APIService.updateLeadStatus(formData);
        if (res.status === 'success') {
            window.fetchAndRenderLeads();
        } else {
            alert('Update failed: ' + (res.message || res.error || 'Unknown error.'));
        }
    } catch (err) {
        console.error('Status update failed:', err);
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    const isAuthorized = window.algraphyAuthReady ? await window.algraphyAuthReady : Boolean(window.algraphyIsEmployee);
    if (!isAuthorized) return;
    window.fetchAndRenderLeads();
});
