/**
 * AlGraphy Studio — Robust Premium Cursor Engine
 * Handles initialization, smooth tracking, and interactive states.
 */
class PremiumCursor {
    constructor() {
        this.hasMoved = false;
        this.isHidden = false;
        this.needsRender = false;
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

        // 4. Setup Movement State (responsive 0.28 lerp with deltaRatio)
        this.pos = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
        this.mouse = { x: this.pos.x, y: this.pos.y };
        this.speed = 0.28;

        // 5. Register GSAP QuickSetters (High Performance GPU Transforms)
        gsap.set(this.cursor, { xPercent: -50, yPercent: -50, opacity: 0 });
        this.xSetter = gsap.quickSetter(this.cursor, "x", "px");
        this.ySetter = gsap.quickSetter(this.cursor, "y", "px");

        // 6. Signal Readiness (CSS hides default cursor only on fine pointer)
        document.body.classList.add('custom-cursor-active');

        this.bindEvents();
        this.startRenderLoop();
    }

    bindEvents() {
        window.addEventListener("mousemove", (e) => {
            this.mouse.x = e.clientX;
            this.mouse.y = e.clientY;
            this.needsRender = true;

            if (!this.hasMoved) {
                this.hasMoved = true;
                this.pos.x = e.clientX;
                this.pos.y = e.clientY;
                this.xSetter(this.pos.x);
                this.ySetter(this.pos.y);
                this.cursor.style.opacity = '1';
            } else if (this.isHidden) {
                this.isHidden = false;
                this.cursor.style.opacity = '1';
            }
        }, { passive: true });

        document.addEventListener("mouseleave", () => {
            this.isHidden = true;
            this.cursor.style.opacity = '0';
            this.cursor.classList.remove('clicking');
        });

        window.addEventListener("blur", () => {
            this.cursor.classList.remove('clicking');
        });

        document.addEventListener("mouseenter", () => {
            if (this.hasMoved) {
                this.isHidden = false;
                this.cursor.style.opacity = '1';
            }
        });

        // Hover Effect using Event Delegation without internal child-boundary flicker
        const interactiveSelector = 'a, button, .nav-item, [onclick], [role="button"], input[type="submit"], input[type="button"], .clickable, .service-card, .project-item, .magnetic-wrap';
        const inputSelector = 'input:not([type="submit"]):not([type="button"]):not([type="reset"]), select, textarea';

        document.addEventListener("mouseover", (e) => {
            const inputEl = e.target.closest(inputSelector);
            if (inputEl) {
                this.cursor.classList.add('cursor-hidden-input');
                this.cursor.classList.remove('active');
                return;
            }
            const interactiveEl = e.target.closest(interactiveSelector);
            if (interactiveEl) {
                this.cursor.classList.add('active');
            }
        });

        document.addEventListener("mouseout", (e) => {
            const inputEl = e.target.closest(inputSelector);
            const nextInput = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest(inputSelector) : null;
            if (inputEl && !nextInput) {
                this.cursor.classList.remove('cursor-hidden-input');
            }
            const interactiveEl = e.target.closest(interactiveSelector);
            const nextInteractive = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest(interactiveSelector) : null;
            if (interactiveEl && !nextInteractive) {
                this.cursor.classList.remove('active');
            }
        });

        // Pure CSS class click feedback (never overwrites CSS scale: 2.9 on .active)
        document.addEventListener("mousedown", () => {
            this.cursor.classList.add('clicking');
        });
        document.addEventListener("mouseup", () => {
            this.cursor.classList.remove('clicking');
        });
    }

    startRenderLoop() {
        gsap.ticker.add(() => {
            if (!this.hasMoved || !this.needsRender) return;

            const dx = this.mouse.x - this.pos.x;
            const dy = this.mouse.y - this.pos.y;

            if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) {
                this.pos.x = this.mouse.x;
                this.pos.y = this.mouse.y;
                this.xSetter(this.pos.x);
                this.ySetter(this.pos.y);
                this.needsRender = false;
                return;
            }

            const dt = 1.0 - Math.pow(1.0 - this.speed, gsap.ticker.deltaRatio());
            this.pos.x += dx * dt;
            this.pos.y += dy * dt;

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
