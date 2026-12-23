/**
 * AlGraphy Studio — UI Enhancements Classes (Powered by GSAP)
 * 
 * TABLE OF CONTENTS:
 * 1. CustomCursor (Compatibility stub — active cursor engine lives in js/cursor-loader.js)
 * 2. ThemeAnimator (Form field micro-interactions)
 * 
 * @package AlGraphy\UI
 */

/**
 * 1. CustomCursor
 * Retained as a lightweight compatibility stub; PremiumCursor in js/cursor-loader.js
 * is the single active cursor engine across public pages.
 */
class CustomCursor {
    constructor() {}
    init() {}
}

/**
 * 2. ThemeAnimator
 * Handles dynamic focus and blur animations for form components.
 * Enhances the premium feel through CSS Variable synchronization and GSAP.
 */
class ThemeAnimator {
    constructor() {
        this.initInputAnimations();
    }

    /**
     * Finds and animates form groups for a reactive UI experience
     */
    initInputAnimations() {
        if (typeof gsap === 'undefined') return;
        const formGroups = document.querySelectorAll('.form-group');

        formGroups.forEach(group => {
            const input = group.querySelector('input, select, textarea');
            const label = group.querySelector('label, h3');

            if (!input) return;

            // FOCUS EVENT: Orchestrate glowing entrance
            input.addEventListener('focus', () => {
                const primaryColor = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || '#dc2726';

                if (label) gsap.to(label, { color: primaryColor, duration: 0.3 });
                gsap.to(input, {
                    borderColor: primaryColor,
                    boxShadow: `0 0 15px rgba(220, 39, 38, 0.4)`,
                    duration: 0.3
                });
            });

            // BLUR EVENT: Graceful return to base state
            input.addEventListener('blur', () => {
                const defaultLabelColor = '#ffffff';
                const defaultBorderColor = 'rgba(255,255,255,0.1)';

                if (label) gsap.to(label, { color: defaultLabelColor, duration: 0.3 });
                gsap.to(input, {
                    borderColor: defaultBorderColor,
                    boxShadow: `none`,
                    duration: 0.3
                });
            });
        });
    }
}
