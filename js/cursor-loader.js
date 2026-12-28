/**
 * AlGraphy Studio — Robust Premium Cursor Engine
 * Handles initialization, smooth tracking, and interactive states.
 */
class PremiumCursor {
    constructor() {
        this.hasMoved = false;
        this.init();
    }

    init() {
        // 1. Only enable on fine-pointer (mouse/trackpad) devices
        const isFinePointer = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
        const isCoarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
        if (!isFinePointer || isCoarsePointer) {
            const existing = document.querySelector('.custom-cursor');
            if (existing) existing.remove();
            return;
        }

        // 2. Check for GSAP availability
        if (!window.gsap) {
            console.warn("GSAP not found. Aborting premium cursor initialization.");
            return;
        }

        // 3. Ensure cursor element exists
        this.cursor = document.querySelector('.custom-cursor');
        if (!this.cursor) {
            this.cursor = document.createElement('div');
            this.cursor.className = 'custom-cursor';
            document.body.appendChild(this.cursor);
        }

        // 4. Setup Movement State
        this.pos = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
        this.mouse = { x: this.pos.x, y: this.pos.y };
        this.speed = 0.15;

        // 5. Register GSAP QuickSetters (High Performance Transforms)
        gsap.set(this.cursor, { xPercent: -50, yPercent: -50, opacity: 0 });
        this.xSetter = gsap.quickSetter(this.cursor, "x", "px");
        this.ySetter = gsap.quickSetter(this.cursor, "y", "px");

        // 6. Signal Readiness (CSS will hide default cursor only on fine pointer)
        document.body.classList.add('custom-cursor-active');

        this.bindEvents();
        this.startRenderLoop();
    }

    bindEvents() {
        window.addEventListener("mousemove", (e) => {
            this.mouse.x = e.clientX;
            this.mouse.y = e.clientY;
            if (!this.hasMoved) {
                this.hasMoved = true;
                this.pos.x = e.clientX;
                this.pos.y = e.clientY;
                gsap.set(this.cursor, { opacity: 1 });
            } else {
                this.cursor.style.opacity = '1';
            }
        });

        document.addEventListener("mouseleave", () => {
            this.cursor.style.opacity = '0';
        });

        document.addEventListener("mouseenter", () => {
            if (this.hasMoved) this.cursor.style.opacity = '1';
        });

        // Hover Effect using Event Delegation
        const interactiveSelector = 'a, button, .nav-item, [onclick], [role="button"], input[type="submit"], input[type="button"], .clickable, .service-card, .project-item, .magnetic-wrap';
        const inputSelector = 'input:not([type="submit"]):not([type="button"]):not([type="reset"]), select, textarea';

        document.addEventListener("mouseover", (e) => {
            if (e.target.closest(inputSelector)) {
                this.cursor.classList.add('cursor-hidden-input');
                this.cursor.classList.remove('active');
                return;
            }
            if (e.target.closest(interactiveSelector)) {
                this.cursor.classList.add('active');
            }
        });

        document.addEventListener("mouseout", (e) => {
            if (e.target.closest(inputSelector)) {
                this.cursor.classList.remove('cursor-hidden-input');
            }
            if (e.target.closest(interactiveSelector)) {
                this.cursor.classList.remove('active');
            }
        });

        // Click Interaction Logic
        document.addEventListener("mousedown", () => {
            gsap.to(this.cursor, { scale: 0.7, duration: 0.15 });
        });
        document.addEventListener("mouseup", () => {
            gsap.to(this.cursor, { scale: 1, duration: 0.15 });
        });
    }

    startRenderLoop() {
        gsap.ticker.add(() => {
            if (!this.hasMoved) return;
            // Smooth Linear Interpolation
            const dt = 1.0 - Math.pow(1.0 - this.speed, gsap.ticker.deltaRatio());

            this.pos.x += (this.mouse.x - this.pos.x) * dt;
            this.pos.y += (this.mouse.y - this.pos.y) * dt;

            this.xSetter(this.pos.x);
            this.ySetter(this.pos.y);
        });
    }
}

// Global Orchestration
(function() {
    const startCursor = () => {
        if (!window.algraphyCursorInstance) {
            window.algraphyCursorInstance = new PremiumCursor();
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', startCursor);
    } else {
        startCursor();
    }

    // Fallback: If for some reason DOMContentLoaded ran before GSAP loaded
    window.addEventListener('load', () => {
        if (!window.algraphyCursorInstance && window.gsap) {
            window.algraphyCursorInstance = new PremiumCursor();
        }
    });
})();
