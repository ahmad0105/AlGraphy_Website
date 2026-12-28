/**
 * AlGraphy Studio — High-Level Entity Manager (Base OOP class)
 * 
 * This class abstracts the common logic for CRUD operations across the dashboard.
 * It handles fetching, rendering, modal toggling, and standard API synchronization.
 */

class BaseManager {
    constructor(config) {
        this.container = document.getElementById(config.containerId);
        this.addModal = document.getElementById(config.addModalId);
        this.editModal = document.getElementById(config.editModalId);
        this.entityName = config.entityName;
        this.items = [];
        this.api = config.api;

        if (this.container) {
            this.bindBaseEvents();
        }
    }

    bindBaseEvents() {
        // Handle window clicks to close modals if clicking overlay
        window.addEventListener('click', (e) => {
            if (e.target === this.addModal) this.closeModal(this.addModal);
            if (e.target === this.editModal) this.closeModal(this.editModal);
        });

        // Close open modals on Escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if (this.addModal && this.addModal.style.display === 'flex') this.closeModal(this.addModal);
                if (this.editModal && this.editModal.style.display === 'flex') this.closeModal(this.editModal);
            }
        });
    }

    async load() {
        if (!this.container) return;
        this.showLoading();
        
        try {
            const res = await this.api.fetch();
            if (res.status === 'success') {
                this.items = this.api.extractData(res);
                this.render();
            } else {
                this.showError(res.message || res.error || `Failed to fetch ${this.entityName} architecture.`);
            }
        } catch (err) {
            console.error(`${this.entityName} Load Error:`, err);
            this.showError("Connection attempt failed.");
        }
    }

    render() {
        this.container.innerHTML = '';
        if (this.items.length === 0) {
            this.showEmptyState();
            return;
        }

        this.items.forEach(item => {
            const element = this.createEntityElement(item);
            this.container.appendChild(element);
        });

        this.onRenderComplete();
    }

    // Abstract placeholder
    createEntityElement(item) {
        throw new Error("createEntityElement() must be implemented by subclass.");
    }

    onRenderComplete() {
        // GSAP Entry Animation — explicit fromTo ensures final state is always stable
        if (window.gsap) {
            gsap.fromTo(
                this.container.children,
                {
                    opacity: 0,
                    y: 30,
                },
                {
                    opacity: 1,
                    y: 0,
                    stagger: 0.08,
                    duration: 0.5,
                    ease: "power2.out",
                    clearProps: "transform" // Clean up after animation so hover CSS works
                }
            );
        }
    }

    openModal(modal, data = null) {
        if (!modal) return;
        if (data) this.fillForm(modal, data);
        modal.style.display = 'flex';
        document.body.classList.add('modal-open');
        const content = modal.querySelector('.modal-content');
        if (window.gsap && content) {
            gsap.fromTo(
                content,
                { scale: 0.9, opacity: 0 },
                { scale: 1, opacity: 1, duration: 0.3, ease: 'power2.out', clearProps: 'transform,opacity' }
            );
        }
    }

    closeModal(modal) {
        if (modal) {
            modal.style.display = 'none';
            const anyOpen = Array.from(document.querySelectorAll('.modal-overlay')).some(
                (m) => m.style.display === 'flex' || m.classList.contains('active')
            );
            document.body.classList.toggle('modal-open', anyOpen);
        }
    }

    showLoading() {
        this.container.innerHTML = `
            <div class="panel-loading-state">
                <i class="fa fa-spinner fa-spin"></i>
                <p>Syncing Logic...</p>
            </div>`;
    }

    showError(msg) {
        const div = document.createElement('div');
        div.className = 'panel-error-state';
        div.textContent = msg == null ? '' : String(msg);
        this.container.innerHTML = '';
        this.container.appendChild(div);
    }

    showEmptyState() {
        const div = document.createElement('div');
        div.className = 'panel-empty-state';
        div.textContent = `No ${this.entityName} found.`;
        this.container.innerHTML = '';
        this.container.appendChild(div);
    }

    async handleDelete(id, deleteFunc) {
        if (!confirm(`Are you sure you want to remove this ${this.entityName}?`)) return;
        
        try {
            const formData = new FormData();
            formData.append('id', id);
            const res = await deleteFunc(formData);
            if (res.status === 'success') {
                await this.load();
            } else {
                alert(res.message || "Action failed.");
            }
        } catch (err) {
            console.error("Delete Error:", err);
        }
    }
}
