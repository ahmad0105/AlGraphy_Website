/**
 * AlGraphy Studio — Core Utility Library
 * 
 * Centralized reusable functions for common tasks across the platform.
 * This acts as an internal 'library' to keep other scripts lean.
 */

const Utils = {
    /**
     * Formatting: Currency with regional support
     */
    formatCurrency: (amount, currency = 'USD') => {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: currency,
        }).format(amount);
    },

    /**
     * Formatting: Date standardizer (Safari-safe for MySQL YYYY-MM-DD HH:MM:SS)
     */
    formatDateSafe: (val, options = { year: 'numeric', month: 'short', day: 'numeric' }) => {
        if (!val) return 'N/A';
        const normalized = String(val).trim().replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})/, '$1T$2');
        const d = new Date(normalized);
        if (isNaN(d.getTime())) return 'N/A';
        return d.toLocaleDateString(undefined, options);
    },

    formatDate: (dateStr) => {
        if (!dateStr) return 'N/A';
        const normalized = String(dateStr).trim().replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})/, '$1T$2');
        const d = new Date(normalized);
        if (isNaN(d.getTime())) return 'N/A';
        const options = { year: 'numeric', month: 'long', day: 'numeric' };
        return d.toLocaleDateString(undefined, options);
    },

    /**
     * Asset URL Resolver (handles Cloudinary, localhost uploads, and relative Assets/ paths)
     */
    resolveAssetUrl: (path, fallback = '') => {
        const raw = path == null ? '' : String(path).trim();
        if (!raw) return fallback || '';
        if (/^(?:javascript|vbscript|data):/i.test(raw)) return fallback || '';
        if (/^https?:\/\//i.test(raw) || raw.startsWith('blob:')) return raw;
        if (raw.startsWith('../') || raw.startsWith('/')) return raw;

        const inPanel = typeof window !== 'undefined' && window.location.pathname.includes('/studio-panel');
        const rootPrefix = inPanel ? '../' : '';

        if (raw.startsWith('Assets/') || raw.startsWith('algraphybackend/')) {
            return `${rootPrefix}${raw}`;
        }

        if (raw.startsWith('uploads/')) {
            const isLocal = typeof window !== 'undefined' &&
                (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
            if (!isLocal) {
                return fallback || '';
            }
            const apiBase = (typeof CONFIG !== 'undefined' && CONFIG.API && CONFIG.API.BASE_URL)
                ? CONFIG.API.BASE_URL
                : '';
            const baseRoot = apiBase.replace(/(?:\/algraphybackend\/public)?\/api\/?$/, '');
            return baseRoot ? `${baseRoot}/algraphybackend/public/${raw}` : `${rootPrefix}algraphybackend/public/${raw}`;
        }

        return `${rootPrefix}${raw}`;
    },

    /**
     * Security: HTML Escape to prevent XSS in dynamic renders
     */
    escapeHTML: (str) => {
        if (str == null) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    /**
     * Optimization: Debounce function for high-frequency events (resize, scroll)
     */
    debounce: (func, wait) => {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    },

    /**
     * State Management: Get Query Param
     */
    getQueryParam: (name) => {
        const urlParams = new URLSearchParams(window.location.search);
        return urlParams.get(name);
    }
};

// Freeze utility to prevent runtime pollution
Object.freeze(Utils);
