/* ============================================================
   AlGraphy Studio — Main Script
   
   TABLE OF CONTENTS:
   1. INITIALIZATION (Lenis Smooth Scroll)
   2. LOADER & PAGE LOAD LOGIC
   3. CUSTOM CURSOR & PROGRESS BAR
   4. NAVIGATION (Hamburger & Links)
   5. HERO SECTION (Entry Animations)
   6. VIDEO MODAL (Showreel Popup)
   7. SERVICES SECTION (Tabs & Parallax)
   8. PORTFOLIO SECTION (Slide-in & Reveal)
   9. FOOTER SECTION (Magnetic Effects)
   10. MODALS (Project & Contact Details)
   ============================================================ */


/* ===========================================
   1. INITIALIZATION — Lenis Smooth Scroll
   =========================================== */

/**
 * Initialize Lenis for smooth scrolling.
 * Lenis intercepts native scroll for a butter-smooth feel.
 */
const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const lenis = new Lenis({
    duration: prefersReducedMotion ? 0 : 1.2,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    smoothWheel: !prefersReducedMotion,
    orientation: 'vertical',
});

/**
 * Sync GSAP ticker with Lenis for consistent timing and perfect animation synchronization.
 * (This replaces the need for a separate requestAnimationFrame loop)
 */
gsap.ticker.add((time) => {
    lenis.raf(time * 1000);
});
gsap.ticker.lagSmoothing(0);

/**
 * observeElement() — Reusable IntersectionObserver wrapper.
 * Observes an element and runs a callback once when it enters the viewport.
 * @param {Element} element - DOM element to observe.
 * @param {Function} callback - Function to run when element is visible.
 * @param {Object} options - IntersectionObserver options (threshold, rootMargin).
 * @returns {IntersectionObserver} The created observer instance.
 */
function observeElement(element, callback, options = {}) {
    const defaults = { threshold: 0.2, rootMargin: '0px' };
    const opts = { ...defaults, ...options };
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                callback(entry.target);
                observer.unobserve(entry.target); // Fire once
            }
        });
    }, opts);
    observer.observe(element);
    return observer;
}

/**
 * observeElementToggle — Fires onEnter when visible and onExit when not.
 * Unlike observeElement, this does NOT unobserve — it keeps watching.
 */
function observeElementToggle(element, onEnter, onExit, options = {}) {
    const defaults = { threshold: 0.5, rootMargin: '0px' };
    const opts = { ...defaults, ...options };
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                onEnter(entry.target);
            } else {
                onExit(entry.target);
            }
        });
    }, opts);
    observer.observe(element);
    return observer;
}

if ('scrollRestoration' in history) {
    history.scrollRestoration = 'manual';
}


/* ===========================================
   2. LOADER & PAGE LOAD
   =========================================== */

/**
 * Dismiss loader and initialize the site on DOMContentLoaded so LCP is never blocked.
 */
const runSiteInit = () => {
    const loader = document.getElementById("loader");

    const initializeSite = () => {
        lenis.resize();
        syncAuthState(); // Synchronize UI with user session (skipped for guests)
        playInitialAnimations();
        initHeroAutoplay();
        initServiceCardLazyBg();
        initFooterVideoObserver();
        drawConnectionLine();
    };

    if (loader) {
        loader.style.pointerEvents = 'none';
        if (prefersReducedMotion) {
            loader.remove();
            initializeSite();
        } else {
            gsap.to(loader, {
                opacity: 0,
                duration: 0.15,
                ease: "power2.out",
                onComplete: () => {
                    loader.remove();
                    initializeSite();
                }
            });
        }
    } else {
        initializeSite();
    }
};

if (document.readyState === 'loading') {
    document.addEventListener("DOMContentLoaded", runSiteInit);
} else {
    runSiteInit();
}

/**
 * optimizeAvatarUrl() — Serves a tiny 64×64 WebP/AVIF avatar via Cloudinary
 * instead of decoding a 1024×1024 image for a 28×28 header circle.
 */
function optimizeAvatarUrl(url) {
    if (!url || typeof url !== 'string') return 'Assets/image/default_avatar.png';
    if (!url.includes('res.cloudinary.com') || !url.includes('/upload/')) return url;
    const parts = url.split('/upload/');
    if (parts.length < 2) return url;
    const segments = parts.slice(1).join('/upload/').replace(/^\/+/, '').split('/');
    const txToken = /^[a-z]{1,3}_[a-zA-Z0-9._:+-]+(?:,[a-z]{1,3}_[a-zA-Z0-9._:+-]+)*$/i;
    while (segments.length > 1 && !/^v\d+$/.test(segments[0]) && txToken.test(segments[0])) {
        segments.shift();
    }
    return `${parts[0]}/upload/f_auto,q_auto,w_64,h_64,c_fill,g_face/${segments.join('/')}`;
}

/**
 * syncAuthState() — Header UI synchronization with authentication status.
 * Uses non-sensitive localStorage flag because PHPSESSID is HttpOnly.
 */
async function syncAuthState() {
    const guestElements = [
        document.getElementById('guestLoginBtn'),
        document.getElementById('guestSignupBtn'),
        document.getElementById('menuLoginBtn')
    ];

    const userElements = [
        document.getElementById('userDashboardBtn'),
        document.getElementById('userHeaderProfile'),
        document.getElementById('menuDashboardBtn'),
        document.getElementById('menuProfileBtn')
    ];

    const showGuestMode = () => {
        guestElements.forEach(el => el?.classList.remove('hidden'));
        userElements.forEach(el => el?.classList.add('hidden'));
    };

    let hasLoginHint = false;
    try {
        hasLoginHint = Boolean(localStorage.getItem('algraphy_logged_in'));
    } catch (_) {
        hasLoginHint = false;
    }

    // Skip /api/client/profile entirely for anonymous visitors (prevents 401 console error & wasted RTT)
    if (!hasLoginHint) {
        showGuestMode();
        return;
    }

    try {
        const response = await APIService.getProfile();

        if (response && response.status === 'success' && response.user) {
            guestElements.forEach(el => el?.classList.add('hidden'));
            userElements.forEach(el => el?.classList.remove('hidden'));

            const userName = document.getElementById('userHeaderName');
            const userAvatar = document.getElementById('userHeaderAvatar');

            if (userName) userName.innerText = response.user.full_name || 'Account';
            if (userAvatar) {
                const rawAvatar = response.user.profile_image || 'Assets/image/default_avatar.png';
                userAvatar.src = optimizeAvatarUrl(rawAvatar);
            }
        } else {
            // Clear stale hint on auth failure / 401 (isSystemError === false)
            if (response && response.isSystemError === false) {
                try { localStorage.removeItem('algraphy_logged_in'); } catch (_) {}
            }
            showGuestMode();
        }
    } catch (err) {
        showGuestMode();
        console.warn("Auth sync failed: Backend currently unreachable.");
    }
}


/* ===========================================
   3. CUSTOM CURSOR & SCROLL PROGRESS BAR
   =========================================== */

const progressBar = document.querySelector(".scroll-progress-bar");

/**
 * Scroll Progress Bar — GPU-composited scaleX based on Lenis scroll progress.
 */
if (progressBar) {
    let lastProgressRatio = -1;
    lenis.on('scroll', ({ scroll, limit }) => {
        const ratio = limit > 0 ? Math.max(0, Math.min(1, scroll / limit)) : 0;
        if (Math.abs(ratio - lastProgressRatio) < 0.0005) return;
        lastProgressRatio = ratio;
        gsap.set(progressBar, { scaleX: ratio });
    });
}


/* ===========================================
   4. NAVIGATION — Hamburger Menu
   =========================================== */

const menuIcon = document.querySelector(".menu-icon");
const menuOverlay = document.querySelector(".menu-overlay");
const menuLinks = document.querySelectorAll(".menu-links a");
let isMenuOpen = false;
let toggleMenu = null;
let previousMenuFocus = null;

/**
 * Toggle the full-screen menu overlay on hamburger icon click.
 * - Opens: fades in overlay, animates links, stops scrolling.
 * - Closes: fades out overlay, resumes scrolling.
 */
if (menuIcon && menuOverlay) {
    toggleMenu = (open) => {
        isMenuOpen = open;
        if (isMenuOpen) {
            previousMenuFocus = document.activeElement;
        }
        menuIcon.classList.toggle("menu-active", isMenuOpen);
        menuIcon.setAttribute("aria-expanded", String(isMenuOpen));
        menuOverlay.setAttribute("aria-hidden", String(!isMenuOpen));
        menuOverlay.inert = !isMenuOpen;

        // Animate overlay visibility
        gsap.to(menuOverlay, {
            opacity: isMenuOpen ? 1 : 0,
            y: isMenuOpen ? 0 : -20,
            pointerEvents: isMenuOpen ? "auto" : "none",
            duration: prefersReducedMotion ? 0 : 0.5,
            ease: "power3.out"
        });

        if (isMenuOpen) {
            if (prefersReducedMotion) {
                gsap.set(menuLinks, { y: 0, opacity: 1 });
                gsap.set(".menu-auth-group", { y: 0, opacity: 1 });
            } else {
                gsap.killTweensOf([menuLinks, ".menu-auth-group"]);
                gsap.fromTo(menuLinks, { y: 18, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.04, duration: 0.3, delay: 0.08, overwrite: "auto" });
                gsap.fromTo(".menu-auth-group", { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, delay: 0.16, overwrite: "auto" });
            }
            lenis.stop();
            menuLinks[0]?.focus();
        } else {
            lenis.start();
            if (previousMenuFocus && typeof previousMenuFocus.focus === 'function') {
                previousMenuFocus.focus();
            }
            previousMenuFocus = null;
        }
    };

    menuIcon.addEventListener("click", () => toggleMenu(!isMenuOpen));

    // Close menu and smooth scroll when a link is clicked
    menuLinks.forEach((link) => {
        link.addEventListener("click", (e) => {
            const targetId = link.getAttribute("href");
            if (targetId && targetId.startsWith("#")) {
                e.preventDefault();
                const targetElement = document.querySelector(targetId);
                if (targetElement) {
                    toggleMenu(false);
                    lenis.scrollTo(targetElement, { offset: 0, duration: prefersReducedMotion ? 0 : 1.5 });
                }
            }
        });
    });
}


/* ===========================================
   5. HERO SECTION — Entry Animation
   =========================================== */

/**
 * playInitialAnimations() — LCP-safe hero entrance.
 * Keeps .hero-title immediately visible at opacity: 1 on initial paint.
 */
function playInitialAnimations() {
    const stats = document.querySelectorAll('.stat-number');

    if (prefersReducedMotion) {
        stats.forEach(stat => {
            const target = parseInt(stat.getAttribute('data-target'), 10);
            stat.textContent = Number.isFinite(target) ? String(target) : '0';
        });
        return;
    }

    // Subtle transform-only motion so nothing blocks LCP or flashes invisible
    const tl = gsap.timeline();
    tl.from(".hero-bg-video", { scale: 1.08, duration: 1.4, ease: "power2.out" }, 0)
        .from(".hero-title", { y: 20, duration: 0.7, ease: "power3.out" }, 0)
        .from([".hero-subtitle", ".cta-button"], { y: 16, duration: 0.6, stagger: 0.08, ease: "power3.out" }, 0.05)
        .from(".hero-stats", { y: 16, duration: 0.6, ease: "power3.out" }, 0.15);

    // Animate hero stat counters
    stats.forEach(stat => {
        const target = parseInt(stat.getAttribute('data-target'), 10);
        if (!Number.isFinite(target)) return;
        const counter = { val: 0 };
        gsap.to(counter, {
            val: target,
            duration: 1.4,
            delay: 0.2,
            ease: "power2.out",
            onUpdate: () => {
                stat.textContent = String(Math.ceil(counter.val));
            }
        });
    });
}

/**
 * initHeroAutoplay() — Safari/iOS-safe autoplay + battery-saving pause helper for #mainHeroVideo.
 * Pauses decoding when scrolled off-screen, when the browser tab is hidden, or when the
 * showreel modal is open; resumes smoothly when visible again.
 */
function initHeroAutoplay() {
    const heroVideo = document.getElementById('mainHeroVideo');
    if (!heroVideo) return;
    if (prefersReducedMotion) {
        heroVideo.pause();
        heroVideo.removeAttribute('autoplay');
        return;
    }

    heroVideo.muted = true;
    heroVideo.defaultMuted = true;
    heroVideo.playsInline = true;
    heroVideo.setAttribute('playsinline', '');
    heroVideo.setAttribute('webkit-playsinline', '');
    heroVideo.removeAttribute('controls');

    let isHeroVisible = true;

    const shouldPlayHero = () => {
        const modalOpen = Boolean(document.querySelector('.video-modal.active'));
        return isHeroVisible && !document.hidden && !modalOpen;
    };

    const tryPlay = () => {
        if (!shouldPlayHero() || !heroVideo.paused) return;
        const playPromise = heroVideo.play();
        if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => {
                // Retry once on the first user interaction (Safari Low Power Mode fallback)
                const unlock = () => {
                    if (!shouldPlayHero()) return;
                    heroVideo.muted = true;
                    heroVideo.play().catch(() => {});
                    ['touchstart', 'pointerdown', 'click', 'scroll'].forEach(evt =>
                        window.removeEventListener(evt, unlock, true)
                    );
                };
                ['touchstart', 'pointerdown', 'click', 'scroll'].forEach(evt =>
                    window.addEventListener(evt, unlock, { once: true, passive: true, capture: true })
                );
            });
        }
    };

    const syncHeroPlayback = () => {
        if (shouldPlayHero()) {
            tryPlay();
        } else if (!heroVideo.paused) {
            heroVideo.pause();
        }
    };

    window.__syncHeroVideoPlayback = syncHeroPlayback;

    tryPlay();
    if (heroVideo.readyState < 2) {
        heroVideo.addEventListener('canplay', tryPlay, { once: true });
    }

    if ('IntersectionObserver' in window) {
        const heroObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                isHeroVisible = entry.isIntersecting;
                syncHeroPlayback();
            });
        }, { threshold: 0.05 });
        heroObserver.observe(heroVideo);
    }

    document.addEventListener('visibilitychange', syncHeroPlayback);
}

/**
 * initServiceCardLazyBg() — Loads .card-image-bg GIFs only on hover/focus
 * (since they are opacity: 0 until hovered), saving ~5.5 MB on initial load.
 */
function initServiceCardLazyBg() {
    const cards = document.querySelectorAll('.service-card');
    cards.forEach(card => {
        const bg = card.querySelector('.card-image-bg[data-bg]');
        if (!bg) return;

        const loadBg = () => {
            const url = bg.getAttribute('data-bg');
            if (!url) return;
            bg.style.backgroundImage = `url('${url.replace(/'/g, "\\'")}')`;
            bg.removeAttribute('data-bg');
        };

        card.addEventListener('pointerenter', loadBg, { once: true });
        card.addEventListener('focusin', loadBg, { once: true });
    });
}

/**
 * initFooterVideoObserver() — Lazy-loads and plays/pauses .footer-bg-video
 * only when the footer approaches the viewport.
 */
function initFooterVideoObserver() {
    const footerVideo = document.querySelector('.footer-bg-video');
    if (!footerVideo) return;

    footerVideo.muted = true;
    footerVideo.defaultMuted = true;
    footerVideo.playsInline = true;
    footerVideo.setAttribute('playsinline', '');
    footerVideo.setAttribute('webkit-playsinline', '');
    footerVideo.removeAttribute('controls');

    let isLoaded = false;
    let isFooterVisible = false;
    const loadFooterVideo = () => {
        if (isLoaded) return;
        isLoaded = true;
        const source = footerVideo.querySelector('source');
        const srcUrl = (source && source.getAttribute('data-src')) || footerVideo.getAttribute('data-src');
        if (srcUrl) {
            if (source) {
                source.src = srcUrl;
            } else {
                footerVideo.src = srcUrl;
            }
            footerVideo.load();
        }
    };

    const syncFooterPlayback = () => {
        if (isFooterVisible && !document.hidden && !prefersReducedMotion) {
            loadFooterVideo();
            footerVideo.play().catch(() => {});
        } else if (isLoaded && !footerVideo.paused) {
            footerVideo.pause();
        }
    };

    if (!('IntersectionObserver' in window)) {
        isFooterVisible = true;
        syncFooterPlayback();
        document.addEventListener('visibilitychange', syncFooterPlayback);
        return;
    }

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            isFooterVisible = entry.isIntersecting;
            syncFooterPlayback();
        });
    }, { rootMargin: '200px', threshold: 0 });

    observer.observe(footerVideo);
    document.addEventListener('visibilitychange', syncFooterPlayback);
}


/* ===========================================
   6. VIDEO MODAL — Showreel Popup
   =========================================== */

const watchBtn = document.querySelector(".cta-button");
const videoModal = document.querySelector(".video-modal");
const showreelVideo = document.querySelector(".showreel-video");
let toggleVideoModal = null;
let previousVideoFocus = null;

/**
 * toggleVideo() — Open or close the video modal.
 */
if (watchBtn && videoModal && showreelVideo) {
    const toggleVideo = (open) => {
        if (open) {
            previousVideoFocus = document.activeElement;
            videoModal.classList.add("active");
            if (window.__syncHeroVideoPlayback) window.__syncHeroVideoPlayback();
            lenis.stop();
            showreelVideo.play().catch(() => {});

            if (prefersReducedMotion) {
                gsap.set(".video-container", { scale: 1, opacity: 1 });
                gsap.set(videoModal, { opacity: 1 });
            } else {
                gsap.fromTo(".video-container",
                    { scale: 0, opacity: 0, x: 0, y: 0, transformOrigin: "center center" },
                    { scale: 1, opacity: 1, x: 0, y: 0, duration: 1.0, ease: "expo.out" }
                );
                gsap.fromTo(videoModal, { opacity: 0 }, { opacity: 1, duration: 0.4 });
            }
            document.querySelector(".close-video")?.focus();
        } else {
            const finishClose = () => {
                videoModal.classList.remove("active");
                showreelVideo.pause();
                showreelVideo.currentTime = 0;
                if (window.__syncHeroVideoPlayback) window.__syncHeroVideoPlayback();
                lenis.start();
                if (previousVideoFocus && typeof previousVideoFocus.focus === 'function') {
                    previousVideoFocus.focus();
                }
                previousVideoFocus = null;
            };

            if (prefersReducedMotion) {
                gsap.set(".video-container", { opacity: 0 });
                gsap.set(videoModal, { opacity: 0 });
                finishClose();
            } else {
                gsap.to(".video-container", { scale: 0.5, opacity: 0, duration: 0.4, ease: "power3.in" });
                gsap.to(videoModal, { opacity: 0, duration: 0.4, onComplete: finishClose });
            }
        }
    };

    toggleVideoModal = toggleVideo;
    watchBtn.addEventListener("click", () => toggleVideo(true));
    document.querySelector(".close-video")?.addEventListener("click", () => toggleVideo(false));
    document.querySelector(".video-overlay")?.addEventListener("click", () => toggleVideo(false));
}


/* ===========================================
   7. SERVICES SECTION — Tabs & Cards Reveal + Parallax
   =========================================== */

// --- Scroll Reveal ---
const servicesSection = document.querySelector(".services-section");
const tabBtns = document.querySelectorAll(".tab-btn");
const serviceGrids = document.querySelectorAll(".services-grid");

// Trigger cinematic entrance & reverse exit animation for service cards inside .container
if (servicesSection && !prefersReducedMotion) {
    observeElementToggle(servicesSection,
        () => {
            const activeGrid = document.querySelector(".services-grid:not(.hidden)");
            if (activeGrid) {
                const cards = activeGrid.querySelectorAll(".service-card");
                gsap.killTweensOf(cards);
                gsap.fromTo(cards,
                    { y: 95, scale: 0.9, rotationX: 12, transformPerspective: 900, opacity: 0 },
                    { y: 0, scale: 1, rotationX: 0, opacity: 1, duration: 1.2, stagger: 0.2, ease: "expo.out", overwrite: "auto" }
                );
            }
        },
        () => {
            const activeGrid = document.querySelector(".services-grid:not(.hidden)");
            if (activeGrid) {
                const cards = activeGrid.querySelectorAll(".service-card");
                gsap.killTweensOf(cards);
                gsap.to(cards, {
                    y: 110,
                    scale: 0.88,
                    rotationX: 14,
                    opacity: 0,
                    duration: 0.9,
                    stagger: 0.12,
                    ease: "power2.inOut",
                    overwrite: "auto"
                });
            }
        },
        { threshold: 0.2 } // Trigger exit while cards are still clearly visible
    );
}

// --- Tabs Logic ---

tabBtns.forEach(btn => {
    btn.addEventListener("click", () => {
        tabBtns.forEach(b => {
            b.classList.remove("active");
            b.setAttribute("aria-selected", "false");
        });
        btn.classList.add("active");
        btn.setAttribute("aria-selected", "true");

        const targetTab = btn.getAttribute("data-tab");
        const allCards = document.querySelectorAll(".services-grid .service-card");
        gsap.killTweensOf(allCards);

        serviceGrids.forEach(grid => {
            if (grid.id === `tab-${targetTab}`) {
                grid.classList.remove("hidden");
                grid.classList.add("active");
                if (!prefersReducedMotion) {
                    gsap.fromTo(grid.querySelectorAll(".service-card"),
                        { y: 50, opacity: 0 },
                        { y: 0, opacity: 1, duration: 0.5, stagger: 0.1, ease: "power2.out", overwrite: "auto" }
                    );
                }
            } else {
                grid.classList.add("hidden");
                grid.classList.remove("active");
            }
        });
    });
});

// --- Mouse Parallax & Magnetic Effect for Cards ---
const serviceCards = document.querySelectorAll(".service-card");
const cardRectCache = new WeakMap();

if (serviceCards.length > 0 && !prefersReducedMotion) {
    // Single shared scroll/resize invalidator instead of 2 listeners per card
    const invalidateAllCardRects = () => {
        serviceCards.forEach(c => cardRectCache.delete(c));
    };
    window.addEventListener("scroll", invalidateAllCardRects, { passive: true });
    window.addEventListener("resize", invalidateAllCardRects, { passive: true });

    serviceCards.forEach((card) => {
        const cardBg = card.querySelector(".card-image-bg");
        if (!cardBg) return;

        // Mouse enter: cache bounding rect and show background with zoom + subtle card scale
        card.addEventListener("mouseenter", () => {
            cardRectCache.set(card, card.getBoundingClientRect());
            gsap.to(cardBg, {
                opacity: 1,
                scale: 1.1,
                duration: 0.45,
                ease: "power2.out",
                overwrite: "auto"
            });
            gsap.to(card, {
                scale: 1.03,
                duration: 0.3,
                ease: "power2.out",
                overwrite: "auto"
            });
        });

        // Mouse move: parallax background + magnetic card movement (pure gsap.to avoids GSAP 3.12.2 quickTo resetTo recursion bug)
        card.addEventListener("mousemove", (e) => {
            const rect = cardRectCache.get(card) || card.getBoundingClientRect();
            const x = e.clientX - rect.left - rect.width / 2;
            const y = e.clientY - rect.top - rect.height / 2;

            gsap.to(cardBg, {
                x: -x * 0.1,
                y: -y * 0.1,
                duration: 0.45,
                ease: "power2.out",
                overwrite: "auto"
            });
            gsap.to(card, {
                x: x * 0.18,
                y: y * 0.18,
                duration: 0.28,
                ease: "power2.out",
                overwrite: "auto"
            });
        }, { passive: true });

        // Mouse leave: reset everything
        card.addEventListener("mouseleave", () => {
            cardRectCache.delete(card);
            gsap.to(cardBg, {
                opacity: 0,
                scale: 1,
                x: 0,
                y: 0,
                duration: 0.45,
                ease: "power2.out",
                overwrite: "auto"
            });
            gsap.to(card, {
                x: 0,
                y: 0,
                scale: 1,
                duration: 0.75,
                ease: "elastic.out(1, 0.35)",
                overwrite: "auto"
            });
        });
    });
}


/* ===========================================
   8. PORTFOLIO SECTION — Alternating Slide-in + Text Reveal
   =========================================== */
/**
 * Portfolio Items — Alternating slide-in with clipPath image reveal.
 * - Even items (0, 2) slide from left, odd items (1, 3) slide from right.
 * - Images reveal top-to-bottom via clipPath animation.
 * - Text appears letter-by-letter using splitTextToSpans helper.
 * - All animations reverse when scrolling up (observeElementToggle).
 */
const cinematicPortfolioItems = document.querySelectorAll(".project-item");

/**
 * Helper: Split text content of an element into individual <span> characters.
 * Preserves <br> and other HTML elements.
 */
function splitTextToSpans(el) {
    if (!el) return [];
    const nodes = Array.from(el.childNodes);
    el.innerHTML = '';
    const spans = [];

    nodes.forEach(node => {
        if (node.nodeType === 3) { // Text node
            // Group characters inside nowrap word wrappers so GSAP never breaks mid-word
            const parts = node.textContent.replace(/[\r\n\t]+/g, ' ').split(/( +)/);
            parts.forEach(part => {
                if (!part) return;
                if (/^ +$/.test(part)) {
                    el.appendChild(document.createTextNode(' '));
                    return;
                }
                const wordWrap = document.createElement('span');
                wordWrap.style.display = 'inline-block';
                wordWrap.style.whiteSpace = 'nowrap';
                for (let i = 0; i < part.length; i++) {
                    const span = document.createElement('span');
                    span.textContent = part[i];
                    span.style.display = 'inline-block';
                    span.style.opacity = '0';
                    wordWrap.appendChild(span);
                    spans.push(span);
                }
                el.appendChild(wordWrap);
            });
        } else {
            el.appendChild(node); // Preserve <br> and other elements
        }
    });
    return spans;
}

cinematicPortfolioItems.forEach((item, index) => {
    const image = item.querySelector(".project-image");
    const text = item.querySelector(".project-text");
    const title = text ? text.querySelector("h3") : null;
    const desc = text ? text.querySelector("p") : null;

    if (prefersReducedMotion) {
        gsap.set(item, { x: 0, opacity: 1 });
        if (image) gsap.set(image, { clipPath: "inset(0 0 0% 0)" });
        if (text) gsap.set(text, { opacity: 1 });
        return;
    }

    // Split text into individual character spans
    const titleSpans = splitTextToSpans(title);
    const descSpans = splitTextToSpans(desc);

    const imgEl = image ? image.querySelector("img") : null;
    const actionBtn = item.querySelector(".magnetic-project-btn");

    // Alternating direction: Even (0, 2) -> from Left, Odd (1, 3) -> from Right
    const xStart = index % 2 === 0 ? -140 : 140;

    // Set initial cinematic hidden state
    gsap.set(item, { x: xStart, scale: 0.94, opacity: 0 });
    if (image) gsap.set(image, { clipPath: "inset(0 0 100% 0)" });
    if (imgEl) gsap.set(imgEl, { scale: 1.18 });
    if (actionBtn) gsap.set(actionBtn, { scale: 0.5, opacity: 0 });
    if (text) gsap.set(text, { opacity: 1 });

    let activeTl = null;

    // Cinematic entrance & matching reverse exit on scroll
    observeElementToggle(item,
        () => {
            if (activeTl) activeTl.kill();
            activeTl = gsap.timeline();

            activeTl.to(item, {
                x: 0,
                scale: 1,
                opacity: 1,
                duration: 1.25,
                ease: "expo.out",
                overwrite: "auto"
            });

            if (image) {
                activeTl.to(image, {
                    clipPath: "inset(0 0 0% 0)",
                    duration: 1.15,
                    ease: "power3.out",
                    overwrite: "auto"
                }, "-=0.95");
            }

            if (imgEl) {
                activeTl.to(imgEl, {
                    scale: 1,
                    duration: 1.35,
                    ease: "power3.out",
                    overwrite: "auto"
                }, "<");
            }

            if (titleSpans.length > 0) {
                activeTl.to(titleSpans, {
                    opacity: 1,
                    duration: 0.06,
                    stagger: 0.022,
                    ease: "none",
                    overwrite: "auto"
                }, "-=0.95");
            }

            if (descSpans.length > 0) {
                activeTl.to(descSpans, {
                    opacity: 1,
                    duration: 0.05,
                    stagger: 0.012,
                    ease: "none",
                    overwrite: "auto"
                }, "-=0.5");
            }

            if (actionBtn) {
                activeTl.to(actionBtn, {
                    scale: 1,
                    opacity: 1,
                    duration: 0.7,
                    ease: "back.out(1.7)",
                    overwrite: "auto"
                }, "-=0.75");
            }
        },
        () => {
            if (activeTl) activeTl.kill();
            activeTl = gsap.timeline();

            if (actionBtn) {
                activeTl.to(actionBtn, { scale: 0.4, opacity: 0, duration: 0.4, ease: "power2.in", overwrite: "auto" });
            }
            if (descSpans.length > 0) {
                activeTl.to(descSpans, { opacity: 0, duration: 0.3, ease: "power1.in", overwrite: "auto" }, "<");
            }
            if (titleSpans.length > 0) {
                activeTl.to(titleSpans, { opacity: 0, duration: 0.35, ease: "power1.in", overwrite: "auto" }, "<");
            }
            if (image) {
                activeTl.to(image, {
                    clipPath: "inset(0 0 100% 0)",
                    duration: 0.75,
                    ease: "power2.inOut",
                    overwrite: "auto"
                }, "<");
            }
            if (imgEl) {
                activeTl.to(imgEl, {
                    scale: 1.18,
                    duration: 0.75,
                    ease: "power2.inOut",
                    overwrite: "auto"
                }, "<");
            }
            activeTl.to(item, {
                x: index % 2 === 0 ? -180 : 180,
                scale: 0.9,
                opacity: 0,
                duration: 0.95,
                ease: "power2.inOut",
                overwrite: "auto"
            }, "-=0.55");
        },
        { threshold: 0.3, rootMargin: '-40px 0px -40px 0px' }
    );
});


/* ===========================================
   9. FOOTER SECTION — Headline + Rectangle + Magnetic Button
   =========================================== */

/**
 * Footer Headline — Letter-by-letter typing reveal.
 * Splits "READY TO START A PROJECT?" into individual <span> characters.
 * Step 1: Characters appear dimmed in sequence (typing effect).
 * Step 2: Characters brighten to white with a trailing light effect.
 */
const footerHeadline = document.querySelector(".footer-headline h2");
if (footerHeadline && !prefersReducedMotion) {
    // Reuse splitTextToSpans helper for consistent text splitting
    splitTextToSpans(footerHeadline);

    // Set initial hidden state for letters (use CSS variable)
    const dimColor = getComputedStyle(document.documentElement).getPropertyValue('--border-light').trim();
    gsap.set(".footer-headline h2 span", { opacity: 0, color: dimColor });

    const footerHeadlineContainer = document.querySelector(".footer-headline");
    if (footerHeadlineContainer) {
        observeElement(footerHeadlineContainer, () => {
            const brightColor = getComputedStyle(document.documentElement).getPropertyValue('--text-primary').trim() || '#ffffff';
            gsap.to(".footer-headline h2 span", {
                opacity: 1,
                color: brightColor,
                duration: 0.25,
                stagger: 0.02,
                ease: "power2.out"
            });
        }, { threshold: 0.05 });
    }
}

/**
 * Footer Rectangle — Animated stroke drawing.
 * The SVG rectangle draws itself when the footer scrolls into view.
 */
const footerRect = document.querySelector(".footer-rect");
if (footerRect && !prefersReducedMotion) {
    const totalLength = footerRect.getTotalLength();

    // Set initial state: stroke fully hidden
    gsap.set(footerRect, {
        strokeDasharray: totalLength,
        strokeDashoffset: totalLength
    });

    const footerContent = document.querySelector(".footer-content");
    if (footerContent) {
        observeElement(footerContent, () => {
            gsap.to(footerRect, {
                strokeDashoffset: 0,
                duration: 3,
                ease: "power1.inOut"
            });
        }, { threshold: 0.1 });
    }
}

/**
 * Footer Magnetic Button — "LET'S TALK" button with magnetic attraction.
 * The button follows the mouse within its wrapper area.
 * On mouse leave, it snaps back with an elastic bounce.
 */
const magWrap = document.querySelector(".magnetic-wrap");
const magBtn = document.querySelector(".magnetic-btn");

if (magWrap && magBtn && !prefersReducedMotion) {
    let magRect = null;
    const invalidateMagRect = () => { magRect = null; };
    window.addEventListener("scroll", invalidateMagRect, { passive: true });
    window.addEventListener("resize", invalidateMagRect, { passive: true });

    magWrap.addEventListener("mouseenter", () => {
        magRect = magWrap.getBoundingClientRect();
    });

    // Mouse move: button follows cursor (pure gsap.to avoids GSAP 3.12.2 quickTo resetTo recursion bug)
    magWrap.addEventListener("mousemove", (e) => {
        const rect = magRect || magWrap.getBoundingClientRect();
        const x = e.clientX - rect.left - rect.width / 2;
        const y = e.clientY - rect.top - rect.height / 2;
        gsap.to(magBtn, {
            x: x * 0.4,
            y: y * 0.4,
            duration: 0.28,
            ease: "power2.out",
            overwrite: "auto"
        });
    }, { passive: true });

    // Mouse leave: snap back to center with bounce
    magWrap.addEventListener("mouseleave", () => {
        magRect = null;
        gsap.to(magBtn, { x: 0, y: 0, duration: 0.75, ease: "elastic.out(1, 0.35)", overwrite: "auto" });
    });
}


/* ===========================================
   10. PROJECT DETAILS MODAL
   =========================================== */

// Database for Projects loaded from backend
const projectsDB = window.algraphyProjects || [];

const projectModal = document.querySelector(".project-modal");
const projectContainer = document.querySelector(".project-modal-container");
const projectContent = document.getElementById("project-modal-content");
const closeProjectBtn = document.querySelector(".close-project");
const projectBtns = document.querySelectorAll(".magnetic-project-btn[data-project-id]");

const escapeHtml = (val) => {
    const str = String(val ?? '');
    const escaped = (typeof Utils !== 'undefined' && typeof Utils.escapeHTML === 'function')
        ? Utils.escapeHTML(str)
        : str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    // Utils.escapeHTML (div.innerHTML) does not encode quotes; always escape for attribute safety
    return escaped
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};

const safeMediaUrl = (url, fallback = 'Assets/image/Aura.webp') => {
    const trimmed = String(url ?? '').trim();
    if (!trimmed) return fallback;
    if (/^(https?:\/\/|\/|Assets\/|uploads\/)/i.test(trimmed)) {
        return escapeHtml(trimmed);
    }
    return fallback;
};

/**
 * Open Project Modal and populate data safely (XSS-escaped)
 */
const openProjectModal = (projectId) => {
    const project = projectsDB.find(p => String(p.ID) === String(projectId));
    if (!project || !projectContent || !projectModal || !projectContainer) return;

    let featuresArray = [];
    try {
        featuresArray = typeof project.Key_Features === 'string' ? JSON.parse(project.Key_Features) : (project.Key_Features || []);
        if (!Array.isArray(featuresArray)) featuresArray = [];
    } catch (e) {
        featuresArray = [];
    }

    const gallery = Array.isArray(project.gallery) ? project.gallery : [];
    const safeName = escapeHtml(project.Project_name || 'Project');
    const safeHeroImg = safeMediaUrl(project.Main_Image);
    const safeCategory = escapeHtml(project.Service_Category || 'General');
    const safeStart = escapeHtml(project.Start_Date || '-');
    const safeEnd = escapeHtml(project.End_Date || '-');
    const safeDesc = escapeHtml(project.Description || '');

    projectContent.innerHTML = `
        <img src="${safeHeroImg}" alt="${safeName}" class="modal-hero-image">

        <div class="modal-details">
            <div class="modal-header">
                <h3 class="modal-title">${safeName}</h3>
                <div class="modal-meta">
                    <span>${safeCategory}</span>
                    <span>${safeStart} — ${safeEnd}</span>
                </div>
            </div>

            <p class="modal-description">${safeDesc}</p>

            <div class="modal-features">
                <h4>Key Features</h4>
                <ul>
                    ${featuresArray.map(f => `<li>${escapeHtml(f)}</li>`).join('')}
                </ul>
            </div>

            <div class="modal-gallery">
                ${gallery.map((img, idx) => `
                    <div class="gallery-item">
                        <img src="${safeMediaUrl(img, '')}" alt="${safeName} gallery image ${idx + 1}" loading="lazy" decoding="async">
                    </div>
                `).join('')}
            </div>

            <div class="modal-cta">
                <button type="button" class="submit-btn trigger-contact">DISCUSS SIMILAR PROJECT</button>
            </div>
        </div>
    `;

    // Bind new contact button
    const triggerContactBtn = projectContent.querySelector(".trigger-contact");
    if (triggerContactBtn) {
        triggerContactBtn.addEventListener("click", () => {
            closeProjectModalFunc(() => {
                if (window.openContactModal) {
                    window.openContactModal();
                } else if (magBtn) {
                    magBtn.click();
                }
            });
        });
    }

    // Show Modal
    previousProjectFocus = document.activeElement;
    projectContainer.setAttribute("data-lenis-prevent", "true");
    projectModal.classList.add("active");
    lenis.stop();
    projectContainer.scrollTop = 0;

    if (prefersReducedMotion) {
        gsap.set(projectContainer, { scaleY: 1, opacity: 1 });
        gsap.set(projectContent, { opacity: 1, y: 0 });
    } else {
        gsap.fromTo(projectContainer,
            { scaleY: 0, opacity: 0 },
            { scaleY: 1, opacity: 1, duration: 0.6, ease: "power2.out" }
        );
        gsap.fromTo(projectContent,
            { opacity: 0, y: 20 },
            { opacity: 1, y: 0, duration: 0.4, delay: 0.3 }
        );
    }
    closeProjectBtn?.focus();
};

/**
 * Close Project Modal
 */
let previousProjectFocus = null;

const closeProjectModalFunc = (callback) => {
    const finishClose = () => {
        projectModal.classList.remove("active");
        lenis.start();
        if (!callback && previousProjectFocus && typeof previousProjectFocus.focus === 'function') {
            previousProjectFocus.focus();
        }
        previousProjectFocus = null;
        if (callback && typeof callback === 'function') callback();
    };

    if (prefersReducedMotion) {
        gsap.set(projectContainer, { scaleY: 0, opacity: 0 });
        finishClose();
    } else {
        gsap.to(projectContainer, {
            scaleY: 0,
            opacity: 0,
            duration: 0.4,
            ease: "power2.in",
            onComplete: finishClose
        });
    }
};

// Event Listeners for Opening
projectBtns.forEach(btn => {
    btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-project-id");
        openProjectModal(id);
    });
});

// Event Listeners for Closing
if (closeProjectBtn) closeProjectBtn.addEventListener("click", () => closeProjectModalFunc());
const projectOverlay = document.querySelector(".project-overlay");
if (projectOverlay) projectOverlay.addEventListener("click", () => closeProjectModalFunc());


/* ===========================================
   11. CONTACT MODAL — Cinematic Reveal
   =========================================== */

const contactModal = document.querySelector(".contact-modal");
const closeContact = document.querySelector(".close-contact");
const contactContainer = document.querySelector(".contact-container");
let previousContactFocus = null;

/**
 * Contact Modal — Open/Close with cinematic vertical expansion.
 */
window.openContactModal = () => {
    if (!contactModal) return;
    previousContactFocus = document.activeElement;
    contactModal.classList.add("active");
    lenis.stop(); // Prevent scrolling while modal is open

    // Allow native scroll inside the container (important for mobile/tablet)
    if (contactContainer) {
        contactContainer.setAttribute("data-lenis-prevent", "true");
        contactContainer.scrollTop = 0;
    }

    if (prefersReducedMotion) {
        gsap.set(contactContainer, { scaleY: 1, opacity: 1 });
        gsap.set(".contact-form > *, .contact-container h2", { y: 0, opacity: 1 });
    } else {
        // Container: vertical expansion reveal
        gsap.fromTo(contactContainer,
            { scaleY: 0, opacity: 0 },
            {
                scaleY: 1,
                opacity: 1,
                duration: 0.6,
                ease: "power2.out"
            }
        );

        // Form content: staggered fade-in
        gsap.fromTo(".contact-form > *, .contact-container h2",
            { y: 20, opacity: 0 },
            {
                y: 0,
                opacity: 1,
                duration: 0.4,
                stagger: 0.1,
                delay: 0.3
            }
        );
    }

    const firstField = contactModal.querySelector('input, button');
    firstField?.focus();
};

const closeContactModal = () => {
    if (!contactModal || !contactContainer) return;
    const finishClose = () => {
        contactModal.classList.remove("active");
        contactContainer.removeAttribute("data-lenis-prevent");
        lenis.start();
        if (previousContactFocus && typeof previousContactFocus.focus === 'function') {
            previousContactFocus.focus();
        }
        previousContactFocus = null;
    };
    if (prefersReducedMotion) {
        gsap.set(contactContainer, { scaleY: 0, opacity: 0 });
        finishClose();
    } else {
        gsap.to(contactContainer, {
            scaleY: 0,
            opacity: 0,
            duration: 0.4,
            ease: "power2.in",
            onComplete: finishClose
        });
    }
};

if (contactModal) {
    if (magBtn) {
        magBtn.addEventListener("click", window.openContactModal);
    }

    if (closeContact) {
        closeContact.addEventListener("click", closeContactModal);
    }

    const overlay = contactModal.querySelector(".contact-overlay");
    if (overlay) {
        overlay.addEventListener("click", closeContactModal);
    }
}

// Escape key closes active modal or menu overlay
document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const alertModal = document.getElementById('customAlert');
    if (alertModal && alertModal.classList.contains('active')) {
        closeCustomAlert();
        return;
    }
    if (contactModal && contactModal.classList.contains('active')) {
        closeContactModal();
        return;
    }
    if (projectModal && projectModal.classList.contains('active')) {
        closeProjectModalFunc();
        return;
    }
    if (videoModal && videoModal.classList.contains('active') && toggleVideoModal) {
        toggleVideoModal(false);
        return;
    }
    if (isMenuOpen && toggleMenu) {
        toggleMenu(false);
    }
});

// Bind Contact Modal to new Service Card Buttons and Footer Link
const contactTriggers = document.querySelectorAll(".card-contact-btn, .footer-contact-trigger");
contactTriggers.forEach(btn => {
    btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation(); // prevent triggering other card effects if any
        if (window.openContactModal) {
            window.openContactModal();
        }
    });
});

// --- Custom Alert System (inline SVG icons — zero FontAwesome dependency) ---
const ALERT_ICON_ERROR = `<svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>`;
const ALERT_ICON_SUCCESS = `<svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`;

let previousAlertFocus = null;

function closeCustomAlert() {
    document.getElementById('customAlert')?.classList.remove('active');
    document.getElementById('customAlertOverlay')?.classList.remove('active');
    if (previousAlertFocus && typeof previousAlertFocus.focus === 'function') {
        previousAlertFocus.focus();
    }
    previousAlertFocus = null;
}

window.showAlert = (title, message, isError = false) => {
    const alertModal = document.getElementById('customAlert');
    const alertOverlay = document.getElementById('customAlertOverlay');
    const alertTitle = document.getElementById('customAlertTitle');
    const alertMsg = document.getElementById('customAlertMessage');
    const alertIcon = alertModal?.querySelector('.alert-icon');

    if (!alertModal) return;

    previousAlertFocus = document.activeElement;

    if (alertTitle) alertTitle.innerText = title;
    if (alertMsg) alertMsg.innerText = message;

    if (alertIcon) {
        alertIcon.innerHTML = isError ? ALERT_ICON_ERROR : ALERT_ICON_SUCCESS;
        alertIcon.style.color = isError ? '#ff4d4d' : 'var(--primary)';
    }

    alertModal.classList.add('active');
    alertOverlay?.classList.add('active');
    document.getElementById('closeAlertBtn')?.focus();
};

document.getElementById('closeAlertBtn')?.addEventListener('click', closeCustomAlert);
document.getElementById('customAlertOverlay')?.addEventListener('click', closeCustomAlert);

// Contact Form Submission Handler (Lead Generation)
const contactForm = document.querySelector('.contact-form');
if (contactForm) {
    contactForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const phone = document.getElementById('phone').value.trim();
        const email = document.getElementById('email').value.trim();

        // 1. Phone Validation (digits, +, spaces, hyphens, parentheses)
        const phoneRegex = /^[0-9+\-\s()]{6,25}$/;
        if (!phoneRegex.test(phone)) {
            window.showAlert('Invalid Phone', 'Please enter a valid phone number (6-25 characters using digits, +, spaces, hyphens, or parentheses).', true);
            return;
        }

        // 2. Email Validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            window.showAlert('Invalid Email', 'Please provide a valid email address so we can reach you.', true);
            return;
        }

        const submitBtn = contactForm.querySelector('.submit-btn');
        const originalText = submitBtn.innerText;
        submitBtn.innerText = 'Sending...';
        submitBtn.disabled = true;

        const formData = new FormData();
        formData.append('name', document.getElementById('name').value);
        formData.append('phone', phone);
        formData.append('email', email);
        formData.append('date', document.getElementById('date').value);
        formData.append('time', document.getElementById('time').value);

        try {
            const res = await APIService.submitLead(formData);
            if (res.status === 'success') {
                window.showAlert(res.title || 'Success', res.message);
                contactForm.reset();
                const closeBtn = document.querySelector('.close-contact');
                if (closeBtn) closeBtn.click();
            } else {
                const detailMsg = res.details ? `\nDetails: ${res.details}` : '';
                window.showAlert('Oops!', (res.message || 'Something went wrong.') + detailMsg, true);
            }
        } catch (err) {
            console.error('Lead submission failed:', err);
            window.showAlert('Error', 'Critical system error. Please try again later.', true);
        } finally {
            submitBtn.innerText = originalText;
            submitBtn.disabled = false;
        }
    });
}

// Smooth scroll for all anchor links (including logo)
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
        // Only if not in menu (already handled there)
        if (this.closest('.menu-overlay')) return;

        const targetId = this.getAttribute('href');
        if (targetId && targetId !== '#') {
            e.preventDefault();
            const targetElement = document.querySelector(targetId);
            if (targetElement) {
                lenis.scrollTo(targetElement, { offset: 0, duration: 1.5 });
            }
        }
    });
});

/* ===========================================
   DYNAMIC ENERGY LINE (Draw on Scroll)
   =========================================== */

// variables to save the length and position of the line
let globalPathLength = 0;
let lineStartY = 0;
let lineEndY = 0;
let lastDashOffset = -1;
let lastSvgHeight = 0;

function drawConnectionLine() {
    const svg = document.getElementById('global-line-svg');
    const path = document.getElementById('dynamic-path');

    const startElem = document.querySelector('.hero-section');
    const projects = document.querySelectorAll('.portfolio-section');
    const endElem = projects[projects.length - 1];

    if (startElem && endElem && svg && path) {
        const newHeight = document.body.scrollHeight;
        if (Math.abs(newHeight - lastSvgHeight) > 2) {
            svg.style.height = newHeight + 'px';
            lastSvgHeight = newHeight;
        }

        const startRect = startElem.getBoundingClientRect();
        const endRect = endElem.getBoundingClientRect();
        const scrollTop = window.scrollY || document.documentElement.scrollTop;

        const x1 = startRect.left + (startRect.width / 2);
        const y1 = startRect.bottom + scrollTop;
        const x2 = endRect.left + (endRect.width / 2);
        const y2 = endRect.bottom + scrollTop;

        lineStartY = y1;
        lineEndY = y2;

        const curveOffset = Math.abs(y2 - y1) / 2;
        const d = `M ${x1} ${y1} 
                   C ${x1} ${y1 + curveOffset}, 
                     ${x2} ${y2 - curveOffset}, 
                     ${x2} ${y2}`;

        path.setAttribute('d', d);

        globalPathLength = path.getTotalLength();
        path.style.strokeDasharray = globalPathLength;
        lastDashOffset = -1;

        updateLineDraw(scrollTop);
    }
}

function updateLineDraw(scrollEvent) {
    const path = document.getElementById('dynamic-path');
    if (!path || globalPathLength === 0) return;

    const scrollY = (scrollEvent && typeof scrollEvent.scroll === 'number')
        ? scrollEvent.scroll
        : (typeof scrollEvent === 'number' ? scrollEvent : window.scrollY);
    const windowHeight = window.innerHeight;

    const drawStart = lineStartY - (windowHeight / 2.5);
    const drawEnd = lineEndY - (windowHeight / 2.5);

    let progress = (scrollY - drawStart) / (drawEnd - drawStart);
    progress = Math.max(0, Math.min(1, progress));

    const nextOffset = globalPathLength - (globalPathLength * progress);
    if (Math.abs(nextOffset - lastDashOffset) >= 0.5) {
        lastDashOffset = nextOffset;
        path.style.strokeDashoffset = nextOffset;
    }
}

// 1. draw the line when the page loads
window.addEventListener('load', () => {
    drawConnectionLine();
    setTimeout(drawConnectionLine, 1200);
});

// 2. debounced ResizeObserver for layout changes
const debouncedDrawLine = (typeof Utils !== 'undefined' && typeof Utils.debounce === 'function')
    ? Utils.debounce(drawConnectionLine, 150)
    : drawConnectionLine;
const resizeObserver = new ResizeObserver(() => {
    debouncedDrawLine();
});
resizeObserver.observe(document.body);

// 3. connect the line draw to the lenis scroll
if (typeof lenis !== 'undefined') {
    lenis.on('scroll', updateLineDraw);
} else {
    // fallback code in case lenis didn't work
    window.addEventListener('scroll', updateLineDraw);
}



