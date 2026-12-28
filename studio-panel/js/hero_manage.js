/**
 * AlGraphy Studio — Hero Section Management Handler (Premium Card Design)
 * 
 * Handles fetching, previewing, and updating the hero section content
 * including background videos and localized titles with `:` line-breaks.
 * 
 * @class HeroHandler
 */

const escapeHeroHtml = (value) => {
    const str = value == null ? '' : String(value);
    const base = (typeof Utils !== 'undefined' && typeof Utils.escapeHTML === 'function')
        ? Utils.escapeHTML(str)
        : str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return base.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
};

/**
 * Inject Cloudinary video delivery transforms (f_auto,q_auto,vc_auto,w_1280)
 * idempotently so repeated saves or pre-transformed URLs never double-insert.
 */
function optimizeCloudinaryVideoUrl(url) {
    if (!url || typeof url !== 'string') return url;
    const uploadMarker = '/video/upload/';
    const markerIdx = url.indexOf(uploadMarker);
    if (!url.includes('res.cloudinary.com') || markerIdx === -1) {
        return url;
    }

    const requiredTransforms = ['f_auto', 'q_auto', 'vc_auto', 'w_1280'];
    const prefix = url.slice(0, markerIdx);
    const rest = url.slice(markerIdx + uploadMarker.length);
    if (!rest) return url;

    const segments = rest.split('/');
    const isVersionSegment = (seg) => /^v\d+$/.test(seg);
    const isTransformSegment = (seg) =>
        /^(?:[a-z]{1,3}_[^,/]+)(?:,[a-z]{1,3}_[^,/]+)*$/i.test(seg);

    let idx = 0;
    while (idx < segments.length - 1 && !isVersionSegment(segments[idx]) && isTransformSegment(segments[idx])) {
        idx++;
    }

    const existingTokens = segments.slice(0, idx).join(',').split(',').map(t => t.trim()).filter(Boolean);
    const remainingPath = segments.slice(idx).join('/');

    if (existingTokens.length > 0 && requiredTransforms.every(t => existingTokens.includes(t))) {
        return url;
    }

    const merged = new Map();
    [...existingTokens, ...requiredTransforms].forEach(token => {
        const key = token.split('_')[0];
        if (!merged.has(key)) merged.set(key, token);
    });

    return `${prefix}${uploadMarker}${Array.from(merged.values()).join(',')}/${remainingPath}`;
}

class HeroHandler {
    constructor() {
        this.heroForm = document.getElementById('heroMgmtForm');
        this.heroMsg = document.getElementById('heroMsg');
        
        // Text Inputs
        this.subtitleInput = document.getElementById('heroSubtitle');
        this.titleInput = document.getElementById('heroTitle');
        
        // Video Inputs & Previews
        this.bgVideoInput = document.getElementById('bgVideoInput');
        this.bgPreview = document.getElementById('heroBgPreview');
        
        this.srVideoInput = document.getElementById('showreelInput');
        this.srPreview = document.getElementById('showreelPreview');

        this.init();
    }

    init() {
        this.fetchHeroData();
        this.bindEvents();
    }

    /**
     * Bind form and input events
     */
    bindEvents() {
        if (this.heroForm) {
            this.heroForm.addEventListener('submit', (e) => this.handleUpdate(e));
        }

        // Real-time video previews with enhanced validation
        this.bgVideoInput.addEventListener('change', (e) => this.handleVideoSelection(e, this.bgPreview));
        this.srVideoInput.addEventListener('change', (e) => this.handleVideoSelection(e, this.srPreview));


    }

    /**
     * Video selection logic with relaxed validation (Handles OS inconsistencies)
     */
    handleVideoSelection(e, previewElem) {
        const file = e.target.files[0];
        if (!file) return;

        const extension = file.name.split('.').pop().toLowerCase();
        const validExtensions = ['mp4', 'webm', 'mov', 'avi', 'mkv'];
        
        // Check both MIME type and Extension for better compatibility
        const isVideoMime = file.type.startsWith('video/');
        const isValidExt = validExtensions.includes(extension);

        if (!isVideoMime && !isValidExt) {
            this.displayStatus({ 
                status: 'error', 
                message: `Format (.${extension}) is not supported. Please use MP4 or WebM.` 
            });
            e.target.value = ''; // Reset input
            return;
        }

        // Limit size check (to match PHP settings if possible, but keep it generous)
        const sizeInMb = file.size / (1024 * 1024);
        if (sizeInMb > 500) {
            this.displayStatus({ 
                status: 'error', 
                message: 'File is too large! (Limit: 500MB)' 
            });
            e.target.value = '';
            return;
        }

        if (previewElem.dataset.blobUrl) {
            URL.revokeObjectURL(previewElem.dataset.blobUrl);
        }
        const url = URL.createObjectURL(file);
        previewElem.dataset.blobUrl = url;
        previewElem.src = url;
        previewElem.load();
        
        // Success feedback
        this.displayStatus({ status: 'success', message: `Video loaded locally. Click PUSH to publish.` });
    }

    /**
     * Fetch current hero data from backend
     */
    async fetchHeroData() {
        try {
            const data = await APIService.getHero();
            
            if (data.status === 'success' && data.hero) {
                if (this.subtitleInput) this.subtitleInput.value = data.hero.subtitle || '';
                if (this.titleInput) this.titleInput.value = data.hero.title || '';
                
                if (data.hero.bg_video && this.bgPreview) {
                    this.bgPreview.src = data.hero.bg_video;
                    this.bgPreview.load();
                    this.bgPreview.play().catch(() => {});
                }
                if (data.hero.showreel_video && this.srPreview) {
                    this.srPreview.src = data.hero.showreel_video;
                    this.srPreview.load();
                    this.srPreview.play().catch(() => {});
                }
            } else if (data) {
                this.displayStatus({ status: 'error', message: data.message || 'Unable to load hero configuration.' });
            }
        } catch (error) {
            console.warn("Hero Data Sync Warning: Database may be empty or unreachable.", error);
            this.displayStatus({ status: 'error', message: 'Failed to load hero configuration. Please check your connection.' });
        }
    }

    /**
     * Handle form submission
     */
    async handleUpdate(e) {
        e.preventDefault();
        
        const submitBtn = this.heroForm.querySelector('button[type="submit"]');
        const originalHtml = submitBtn.innerHTML;
        
        // Visual feedback for heavy media uploads
        submitBtn.innerHTML = '<i class="fa fa-spinner fa-spin"></i> PUBLISHING (0-100%)...';
        submitBtn.disabled = true;

        const formData = new FormData();
        formData.append('subtitle', this.subtitleInput.value);
        formData.append('title', this.titleInput.value);
        
        try {
            // Helper for Direct Cloudinary Upload
            const uploadToCloudinary = async (file) => {
                const cloudName = 'virgvitp'; // From your config
                // SECURITY NOTE: Restrict the unsigned preset 'ml_default' in the Cloudinary
                // dashboard (allowed formats, max file size, folder, and signed uploads/referrer limits).
                const unsignedPreset = 'ml_default';
                const url = `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`;
                
                const cData = new FormData();
                cData.append('file', file);
                cData.append('upload_preset', unsignedPreset);
                
                const res = await fetch(url, { method: 'POST', body: cData });
                const json = await res.json();
                if (json.secure_url) return optimizeCloudinaryVideoUrl(json.secure_url);
                throw new Error(json.error?.message || "Cloudinary Upload Failed");
            };

            if (this.bgVideoInput.files[0]) {
                submitBtn.innerHTML = '<i class="fa fa-spinner fa-spin"></i> UPLOADING BG VIDEO...';
                const bgUrl = await uploadToCloudinary(this.bgVideoInput.files[0]);
                formData.append('hero_bg_video_url_direct', optimizeCloudinaryVideoUrl(bgUrl));
            }
            
            if (this.srVideoInput.files[0]) {
                submitBtn.innerHTML = '<i class="fa fa-spinner fa-spin"></i> UPLOADING SHOWREEL...';
                const srUrl = await uploadToCloudinary(this.srVideoInput.files[0]);
                formData.append('showreel_video_url_direct', optimizeCloudinaryVideoUrl(srUrl));
            }

            const response = await APIService.updateHero(formData);
            
            submitBtn.innerHTML = originalHtml;
            submitBtn.disabled = false;

            this.displayStatus(response);
            
            // If session expired (401 handled by request logic), prompt login
            if (response.error && response.error.includes("login")) {
                window.location.href = "../auth";
            }
        } catch (err) {
            submitBtn.innerHTML = originalHtml;
            submitBtn.disabled = false;
            this.displayStatus({ status: 'error', message: "Network error during upload. Please check your connection and try again." });
        }
    }

    /**
     * Standardized notification display
     */
    displayStatus(response) {
        this.heroMsg.className = `auth-msg ${response.status === 'success' ? 'success' : 'error'}`;
        const safeMsg = escapeHeroHtml(response.message || response.error || '');
        this.heroMsg.innerHTML = response.status === 'success'
            ? `<i class="fa fa-check-circle"></i> ${safeMsg}`
            : `<i class="fa fa-exclamation-triangle"></i> ${safeMsg}`;
        
        if (response.status === 'success') {
            // Clear message slowly
            setTimeout(() => { if(this.heroMsg) this.heroMsg.innerHTML = ''; }, 8000);
        }
    }
}

// Global Application Initialization
document.addEventListener('DOMContentLoaded', async () => {
    const isAuthorized = window.algraphyAuthReady ? await window.algraphyAuthReady : Boolean(window.algraphyIsEmployee);
    if (!isAuthorized) return;
    new HeroHandler();
});
