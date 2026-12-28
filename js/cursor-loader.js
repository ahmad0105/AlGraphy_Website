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
            this.cursor.classList.remove('clicking', 'on-red');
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

        const updateRedContrast = (el) => {
            if (!el || el === document.documentElement) {
                this.cursor.classList.remove('on-red');
                return;
            }
            this.cursor.classList.toggle('on-red', this.isOverRedSurface(el));
        };

        document.addEventListener("mouseover", (e) => {
            const inputEl = e.target.closest(inputSelector);
            if (inputEl) {
                this.cursor.classList.add('cursor-hidden-input');
                this.cursor.classList.remove('active', 'on-red');
                return;
            }
            const interactiveEl = e.target.closest(interactiveSelector);
            if (interactiveEl) {
                this.cursor.classList.add('active');
            }
            updateRedContrast(e.target);
            // Re-check once after hover CSS styles/transitions kick in
            if (interactiveEl) {
                setTimeout(() => {
                    if (interactiveEl.matches(':hover')) {
                        updateRedContrast(interactiveEl);
                    }
                }, 120);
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
            if (e.relatedTarget) {
                updateRedContrast(e.relatedTarget);
            } else {
                this.cursor.classList.remove('on-red');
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

    /**
     * Checks the closest non-transparent background color behind an element.
     * Returns true for red-dominant surfaces (e.g. #dc2726, #b31e1e, hover-red buttons),
     * while returning false on dark cut-outs/surfaces inside red containers.
     */
    isOverRedSurface(startEl) {
        let el = startEl;
        while (el && el.nodeType === 1 && el !== document.documentElement) {
            if (el === this.cursor) {
                el = el.parentElement;
                continue;
            }
            const bg = window.getComputedStyle(el).backgroundColor;
            if (bg && bg !== 'transparent') {
                const match = bg.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s\/]+([\d.]+))?\s*\)/i);
                if (match) {
                    const r = parseFloat(match[1]);
                    const g = parseFloat(match[2]);
                    const b = parseFloat(match[3]);
                    const a = match[4] !== undefined ? parseFloat(match[4]) : 1;
                    if (a >= 0.45) {
                        return r >= 135 && r > g * 1.6 && r > b * 1.6;
                    }
                }
            }
            el = el.parentElement;
        }
        return false;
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
