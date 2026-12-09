/* ==========================================================================
   Portfolio Application — Multi-Page Architecture driven by portfolio.json
   ========================================================================== */

(() => {
  'use strict';

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const prefersReducedMotion = () => reducedMotionQuery.matches;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const SVG_NS = 'http://www.w3.org/2000/svg';

  /* ------------------------------------------------------------------------
     Helpers
     ------------------------------------------------------------------------ */
  function getCurrentPageId() {
    const bodyPage = document.body && document.body.dataset.page;
    if (bodyPage) return bodyPage.trim().toLowerCase();

    const path = window.location.pathname.toLowerCase();
    const file = path.split('/').pop() || 'index.html';
    if (!file || file === 'index.html' || file === 'index') return 'home';
    return file.replace(/\.html?$/, '');
  }

  function isPlaceholderValue(value) {
    if (typeof value !== 'string') return true;
    const trimmed = value.trim();
    return trimmed === '' || /^\[.*\]$/.test(trimmed);
  }

  function isSafeHref(url) {
    if (typeof url !== 'string') return false;
    const trimmed = url.trim();
    if (!trimmed || isPlaceholderValue(trimmed)) return false;
    return /^(https?:\/\/|mailto:|tel:|#|\.?\/)/i.test(trimmed);
  }

  function getContrastInk(hexColor) {
    const clean = String(hexColor || '').replace('#', '');
    if (!/^[0-9a-f]{6}$/i.test(clean)) return '#0D1F30';
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return luminance > 0.52 ? '#0D1F30' : '#FFFFFF';
  }

  function setMetaContent(selector, value) {
    const el = $(selector);
    if (el && value) el.setAttribute('content', value);
  }

  function setText(selectorOrEl, value) {
    const el = typeof selectorOrEl === 'string' ? $(selectorOrEl) : selectorOrEl;
    if (el) el.textContent = value || '';
  }

  function createSvgIcon(kind) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.85');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    if (kind === 'chevron') {
      svg.setAttribute('class', 'nav-dropdown__chevron');
      svg.innerHTML = '<polyline points="6 9 12 15 18 9"></polyline>';
      return svg;
    }

    svg.setAttribute('width', '18');
    svg.setAttribute('height', '18');

    if (kind === 'email') {
      svg.innerHTML =
        '<rect x="3" y="5" width="18" height="14" rx="2"></rect><polyline points="3 7 12 13 21 7"></polyline>';
    } else if (kind === 'phone') {
      svg.innerHTML =
        '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92z"></path>';
    } else if (kind === 'linkedin') {
      svg.innerHTML =
        '<path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"></path><rect x="2" y="9" width="4" height="12"></rect><circle cx="4" cy="4" r="2"></circle>';
    } else if (kind === 'github') {
      svg.innerHTML =
        '<path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"></path>';
    } else if (kind === 'download') {
      svg.setAttribute('class', 'btn-icon');
      svg.innerHTML =
        '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line>';
    }

    return svg;
  }

  function copyTextWithFeedback(button, text, idleLabel) {
    if (!button) return;
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(text);
        button.textContent = 'Copied';
      } catch {
        const helper = document.createElement('textarea');
        helper.value = text;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        try {
          document.execCommand('copy');
          button.textContent = 'Copied';
        } catch {
          button.textContent = 'Copy failed';
        }
        helper.remove();
      }
      setTimeout(() => {
        button.textContent = idleLabel;
      }, 1800);
    });
  }

  function createStatPill(label, value) {
    const box = document.createElement('div');
    box.className = 'stat-pill';
    const val = document.createElement('strong');
    val.className = 'stat-pill__value';
    val.textContent = value || '';
    const lbl = document.createElement('span');
    lbl.className = 'stat-pill__label';
    lbl.textContent = label || '';
    box.append(val, lbl);
    return box;
  }

  function createFilterBar(container, options, activeValue, onSelect) {
    if (!container) return;
    container.innerHTML = '';
    options.forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'filter-pill';
      btn.textContent = opt;
      btn.setAttribute('aria-pressed', String(opt === activeValue));
      btn.addEventListener('click', () => {
        $$('.filter-pill', container).forEach((pill) =>
          pill.setAttribute('aria-pressed', String(pill === btn))
        );
        onSelect(opt);
      });
      container.appendChild(btn);
    });
  }

  /* ------------------------------------------------------------------------
     Theme, Meta & Ambient Background
     ------------------------------------------------------------------------ */
  function applyTheme(theme) {
    if (!theme) return;
    const root = document.documentElement;
    const colors = theme.colors || {};
    const fonts = theme.fonts || {};

    setMetaContent('meta[name="theme-color"]', '#582594');
    if (colors.accent) {
      root.style.setProperty('--accent', colors.accent);
      root.style.setProperty('--accent-ink', getContrastInk(colors.accent));
    }

    if (fonts.heading) {
      root.style.setProperty('--font-heading', `'${fonts.heading}', system-ui, sans-serif`);
    }
    if (fonts.body) {
      root.style.setProperty('--font-body', `'${fonts.body}', system-ui, sans-serif`);
    }

    const fontFamilies = [fonts.heading, fonts.body]
      .filter(Boolean)
      .filter((name, idx, arr) => arr.indexOf(name) === idx)
      .map((name) => `family=${encodeURIComponent(name).replace(/%20/g, '+')}:wght@400;500;600;700`);

    if (fontFamilies.length > 0) {
      const linkEl = $('#dynamic-fonts-link');
      if (linkEl) {
        linkEl.href = `https://fonts.googleapis.com/css2?${fontFamilies.join('&')}&display=swap`;
      }
    }
  }

  function applyMeta(meta, currentPage) {
    if (!meta || currentPage !== 'home') return;
    if (meta.title) {
      document.title = meta.title;
      setMetaContent('meta[property="og:title"]', meta.title);
      setMetaContent('meta[name="twitter:title"]', meta.title);
    }
    if (meta.description) {
      setMetaContent('meta[name="description"]', meta.description);
      setMetaContent('meta[property="og:description"]', meta.description);
      setMetaContent('meta[name="twitter:description"]', meta.description);
    }
  }

  function applyBackground(hero) {
    if (!hero || isPlaceholderValue(hero.backgroundPhoto)) return;
    const bgUrl = `url("${hero.backgroundPhoto.replace(/"/g, '%22')}")`;
    const siteBg = $('#site-bg');
    const heroBg = $('#hero-bg');
    if (siteBg) siteBg.style.backgroundImage = bgUrl;
    if (heroBg) heroBg.style.backgroundImage = bgUrl;
  }

  /* ------------------------------------------------------------------------
     1. Loading Screen (Home first-visit preloader)
     ------------------------------------------------------------------------ */
  function runLoader(loaderConfig, currentPage, onComplete) {
    const loader = $('#loader');
    const textEl = $('#loader-text');
    const percentEl = $('#loader-percent');
    const barEl = $('#loader-bar');

    let alreadyShown = false;
    try {
      alreadyShown = sessionStorage.getItem('mj_loader_done') === '1';
    } catch {
      alreadyShown = false;
    }

    if (!loader || currentPage !== 'home' || alreadyShown) {
      if (loader) {
        loader.classList.add('is-done');
        loader.setAttribute('aria-hidden', 'true');
      }
      document.body.classList.remove('is-loading');
      onComplete();
      return;
    }

    document.body.classList.add('is-loading');
    if (textEl) textEl.textContent = (loaderConfig && loaderConfig.text) || '';

    const duration = prefersReducedMotion() ? 100 : 850;
    const start = performance.now();

    function tick(now) {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const value = Math.round(eased * 100);

      if (percentEl) percentEl.textContent = `${value}%`;
      if (barEl) barEl.style.width = `${value}%`;

      if (progress < 1) {
        requestAnimationFrame(tick);
      } else {
        setTimeout(() => {
          loader.classList.add('is-done');
          loader.setAttribute('aria-hidden', 'true');
          document.body.classList.remove('is-loading');
          try {
            sessionStorage.setItem('mj_loader_done', '1');
          } catch {}
          onComplete();
        }, prefersReducedMotion() ? 0 : 150);
      }
    }

    requestAnimationFrame(tick);
  }

  /* ------------------------------------------------------------------------
     2. Header, Dropdown Menus, Mobile Drawer & Smooth Page Transitions
     ------------------------------------------------------------------------ */
  function initHeader(data, currentPage) {
    const brandEl = $('#header-brand');
    const navList = $('#nav-list');
    const mobileNavList = $('#mobile-nav-list');
    const ctaEl = $('#header-cta');
    const mobileCtaEl = $('#mobile-cta');
    const timeWrap = $('#local-time-wrap');
    const mobileTimeWrap = $('#mobile-time-wrap');
    const timeEl = $('#local-time');
    const mobileTimeEl = $('#mobile-local-time');
    const menuToggle = $('#menu-toggle');
    const drawer = $('#mobile-drawer');

    const rawTitle = (data.meta && data.meta.title) || 'Mubin Imran Jahagirdar';
    const brandName = rawTitle.split('|')[0].trim() || rawTitle;
    if (brandEl) {
      brandEl.textContent = brandName;
      brandEl.href = './index.html';
    }

    const navItems = Array.isArray(data.navigation) ? data.navigation : [];
    const dropdownControllers = [];

    function closeAllDropdowns(exceptController = null) {
      dropdownControllers.forEach((ctrl) => {
        if (ctrl !== exceptController) ctrl.close(false);
      });
    }

    function isDrawerOpen() {
      return Boolean(drawer && drawer.classList.contains('is-open'));
    }

    function openDrawer() {
      if (!drawer || !menuToggle) return;
      drawer.hidden = false;
      drawer.inert = false;
      drawer.setAttribute('aria-hidden', 'false');
      requestAnimationFrame(() => drawer.classList.add('is-open'));
      menuToggle.setAttribute('aria-expanded', 'true');
      menuToggle.setAttribute('aria-label', 'Close navigation menu');
      document.body.style.overflow = 'hidden';
      const firstFocusable = $('a, button', drawer);
      if (firstFocusable) firstFocusable.focus();
    }

    function closeDrawer(restoreFocus = true) {
      if (!drawer || !menuToggle || !isDrawerOpen()) return;
      drawer.classList.remove('is-open');
      drawer.inert = true;
      drawer.setAttribute('aria-hidden', 'true');
      menuToggle.setAttribute('aria-expanded', 'false');
      menuToggle.setAttribute('aria-label', 'Open navigation menu');
      document.body.style.overflow = '';
      if (restoreFocus) menuToggle.focus();
    }

    if (drawer) {
      drawer.hidden = false;
      drawer.inert = true;
      drawer.setAttribute('aria-hidden', 'true');
    }

    if (navList) navList.innerHTML = '';
    if (mobileNavList) mobileNavList.innerHTML = '';

    // Desktop Navigation (keeps dropdown structure clean)
    navItems.forEach((item) => {
      const hasDropdown = Array.isArray(item.dropdown) && item.dropdown.length > 0;

      if (!hasDropdown) {
        const isActive = item.page === currentPage;

        if (navList) {
          const li = document.createElement('li');
          li.className = 'nav__item';
          const a = document.createElement('a');
          a.className = 'nav__link';
          a.href = item.href || './index.html';
          a.textContent = item.label || '';
          if (isActive) a.setAttribute('aria-current', 'page');
          li.appendChild(a);
          navList.appendChild(li);
        }
        return;
      }

      const childHasActive = item.dropdown.some((sub) => sub.page === currentPage);

      if (navList) {
        const li = document.createElement('li');
        li.className = 'nav__item nav-dropdown';

        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'nav-dropdown__trigger';
        if (childHasActive) trigger.classList.add('is-active-parent');
        trigger.setAttribute('aria-expanded', 'false');
        trigger.setAttribute('aria-haspopup', 'true');

        const labelSpan = document.createElement('span');
        labelSpan.textContent = item.label || 'More';
        const chevron = createSvgIcon('chevron');
        trigger.append(labelSpan, chevron);

        const menu = document.createElement('ul');
        menu.className = 'nav-dropdown__menu';
        menu.setAttribute('role', 'menu');

        const subLinks = [];
        item.dropdown.forEach((sub) => {
          const subLi = document.createElement('li');
          subLi.setAttribute('role', 'none');

          const subA = document.createElement('a');
          subA.className = 'nav-dropdown__link';
          subA.setAttribute('role', 'menuitem');
          subA.href = sub.href || '#';
          if (sub.page === currentPage) {
            subA.setAttribute('aria-current', 'page');
          }

          const titleRow = document.createElement('span');
          titleRow.className = 'nav-dropdown__title-row';
          const titleText = document.createElement('span');
          titleText.textContent = sub.label || '';
          const arrow = document.createElement('span');
          arrow.setAttribute('aria-hidden', 'true');
          arrow.textContent = '→';
          titleRow.append(titleText, arrow);
          subA.appendChild(titleRow);

          if (sub.desc) {
            const descSpan = document.createElement('span');
            descSpan.className = 'nav-dropdown__desc';
            descSpan.textContent = sub.desc;
            subA.appendChild(descSpan);
          }

          subLi.appendChild(subA);
          menu.appendChild(subLi);
          subLinks.push(subA);
        });

        li.append(trigger, menu);
        navList.appendChild(li);

        let closeTimer = null;
        let openedBy = null;
        let hoverStamp = 0;

        const ctrl = {
          open(mode = 'click') {
            clearTimeout(closeTimer);
            closeAllDropdowns(ctrl);
            li.classList.add('is-open');
            trigger.setAttribute('aria-expanded', 'true');
            openedBy = mode;
            if (mode === 'hover') hoverStamp = performance.now();
          },
          close(restoreFocus = false) {
            clearTimeout(closeTimer);
            li.classList.remove('is-open');
            trigger.setAttribute('aria-expanded', 'false');
            openedBy = null;
            if (restoreFocus) trigger.focus();
          },
          contains(target) {
            return li.contains(target);
          },
        };
        dropdownControllers.push(ctrl);

        li.addEventListener('pointerenter', (e) => {
          if (e.pointerType === 'touch') return;
          clearTimeout(closeTimer);
          if (!li.classList.contains('is-open')) {
            ctrl.open('hover');
          }
        });

        li.addEventListener('pointerleave', (e) => {
          if (e.pointerType === 'touch') return;
          if (openedBy === 'hover') {
            clearTimeout(closeTimer);
            closeTimer = setTimeout(() => {
              if (openedBy === 'hover') ctrl.close(false);
            }, 160);
          }
        });

        trigger.addEventListener('click', (e) => {
          e.stopPropagation();
          const isOpen = li.classList.contains('is-open');
          if (isOpen && openedBy === 'hover' && performance.now() - hoverStamp < 380) {
            openedBy = 'click';
            return;
          }
          if (isOpen) {
            ctrl.close(false);
          } else {
            ctrl.open('click');
          }
        });

        trigger.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            ctrl.open('click');
            if (subLinks[0]) subLinks[0].focus();
          } else if (e.key === 'Escape') {
            ctrl.close(true);
          }
        });

        menu.addEventListener('keydown', (e) => {
          const idx = subLinks.indexOf(document.activeElement);
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            const next = subLinks[(idx + 1) % subLinks.length];
            if (next) next.focus();
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            const prev = subLinks[(idx - 1 + subLinks.length) % subLinks.length];
            if (prev) prev.focus();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            ctrl.close(true);
          }
        });

        li.addEventListener('focusout', (e) => {
          if (e.relatedTarget && !li.contains(e.relatedTarget)) {
            ctrl.close(false);
          }
        });

        subLinks.forEach((link) => {
          link.addEventListener('click', () => ctrl.close(false));
        });
      }
    });

    // Mobile Navigation Menu — Displays ALL pages/sections directly in one clean list
    if (mobileNavList) {
      const mobileEntries = [
        { label: 'Home', href: './index.html', page: 'home' },
        { label: 'About Me', href: './about.html', page: 'about' },
        { label: 'Education', href: './education.html', page: 'education' },
        { label: 'Skills', href: './skills.html', page: 'skills' },
        { label: 'Projects', href: './projects.html', page: 'projects' },
        { label: 'Experience / Internships', href: './experience.html', page: 'experience' },
        { label: 'Certifications', href: './certificates.html', page: 'certificates' },
        { label: 'Achievements', href: './achievements.html', page: 'achievements' },
        { label: 'Resume', href: (data.contact && data.contact.resumeView) || './assets/resume.html', page: 'resume', external: true },
        { label: 'Contact', href: './contact.html', page: 'contact' },
        { label: 'Admin Dashboard', href: './admin.html', page: 'admin' },
      ];

      mobileEntries.forEach((entry) => {
        const mLi = document.createElement('li');
        const mA = document.createElement('a');
        mA.className = 'mobile-nav__link';
        mA.href = entry.href;
        if (entry.external) {
          mA.target = '_blank';
          mA.rel = 'noopener noreferrer';
        }
        mA.innerHTML = '<span></span><span aria-hidden="true">→</span>';
        mA.firstElementChild.textContent = entry.label;
        if (entry.external) mA.lastElementChild.textContent = '↗';
        if (entry.page === currentPage) {
          mA.setAttribute('aria-current', 'page');
        }
        mA.addEventListener('click', () => closeDrawer(false));
        mLi.appendChild(mA);
        mobileNavList.appendChild(mLi);
      });
    }

    // Mobile Drawer Download Resume Button
    const drawerFooter = $('.mobile-drawer__footer', drawer);
    if (drawerFooter) {
      let actionsBox = $('.mobile-drawer__actions', drawerFooter);
      if (!actionsBox) {
        actionsBox = document.createElement('div');
        actionsBox.className = 'mobile-drawer__actions';
        drawerFooter.appendChild(actionsBox);
      }

      let mobileResumeBtn = $('#mobile-resume-download', drawerFooter);
      if (!mobileResumeBtn) {
        mobileResumeBtn = document.createElement('a');
        mobileResumeBtn.id = 'mobile-resume-download';
        mobileResumeBtn.className = 'btn btn--primary';
        actionsBox.prepend(mobileResumeBtn);
      }
      const resumePath =
        (data.contact && data.contact.resumeDownload) ||
        './assets/Mubin_Imran_Jahagirdar_Resume.pdf';
      const resumeName =
        (data.contact && data.contact.resumeFileName) ||
        'Mubin_Imran_Jahagirdar_Resume.pdf';
      mobileResumeBtn.href = resumePath;
      mobileResumeBtn.setAttribute('download', resumeName);
      mobileResumeBtn.innerHTML = '';
      mobileResumeBtn.append(createSvgIcon('download'), document.createTextNode('Download Resume'));
      mobileResumeBtn.addEventListener('click', () => closeDrawer(false));

      if (mobileCtaEl && mobileCtaEl.parentElement !== actionsBox) {
        mobileCtaEl.className = 'btn btn--ghost';
        actionsBox.appendChild(mobileCtaEl);
      }
    }

    // Global dismiss handlers for desktop dropdowns & mobile drawer
    document.addEventListener('click', (e) => {
      const insideAny = dropdownControllers.some((ctrl) => ctrl.contains(e.target));
      if (!insideAny) closeAllDropdowns();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeAllDropdowns();
        if (isDrawerOpen()) closeDrawer(true);
      }
    });

    // CTA
    const ctaText = (data.header && data.header.cta) || 'Start a project';
    const ctaHref = (data.header && data.header.ctaHref) || './contact.html';
    if (ctaEl) {
      ctaEl.textContent = ctaText;
      ctaEl.href = ctaHref;
    }
    if (mobileCtaEl) {
      mobileCtaEl.textContent = ctaText;
      mobileCtaEl.href = ctaHref;
      mobileCtaEl.addEventListener('click', () => closeDrawer(false));
    }

    // Live Local Time
    if (data.header && data.header.showLocalTime && timeWrap && timeEl) {
      timeWrap.hidden = false;
      if (mobileTimeWrap) mobileTimeWrap.hidden = false;

      const formatter = new Intl.DateTimeFormat(undefined, {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      const updateClock = () => {
        const now = new Date();
        const formatted = formatter.format(now);
        const iso = now.toISOString();
        timeEl.textContent = formatted;
        timeEl.setAttribute('datetime', iso);
        if (mobileTimeEl) {
          mobileTimeEl.textContent = formatted;
          mobileTimeEl.setAttribute('datetime', iso);
        }
      };

      updateClock();
      setInterval(updateClock, 1000);
    }

    if (menuToggle && drawer) {
      menuToggle.addEventListener('click', () => {
        if (!isDrawerOpen()) openDrawer();
        else closeDrawer(true);
      });
    }

    window.addEventListener('pageshow', () => closeDrawer(false));
    window.addEventListener('popstate', () => closeDrawer(false));

    // Close mobile drawer automatically if viewport widens to desktop
    const desktopQuery = window.matchMedia('(min-width: 900px)');
    const onResizeDesktop = (e) => {
      if (e.matches && isDrawerOpen()) {
        closeDrawer(false);
      }
    };
    if (typeof desktopQuery.addEventListener === 'function') {
      desktopQuery.addEventListener('change', onResizeDesktop);
    }
  }

  function initPageTransitions() {
    window.addEventListener('pageshow', () => {
      document.body.classList.remove('is-page-leaving');
    });

    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const link = e.target.closest('a[href]');
      if (!link) return;

      const rawHref = link.getAttribute('href') || '';
      if (link.hasAttribute('download') || link.target === '_blank' || /\.pdf(\?|$)/i.test(rawHref)) {
        return;
      }
      if (!rawHref || rawHref.startsWith('#') || /^(mailto:|tel:|javascript:)/i.test(rawHref)) {
        return;
      }

      let targetUrl;
      try {
        targetUrl = new URL(link.href, window.location.href);
      } catch {
        return;
      }

      if (targetUrl.origin !== window.location.origin) return;
      if (
        targetUrl.pathname === window.location.pathname &&
        targetUrl.search === window.location.search &&
        targetUrl.hash
      ) {
        return;
      }

      if (prefersReducedMotion()) return;

      e.preventDefault();
      document.body.classList.add('is-page-leaving');
      setTimeout(() => {
        window.location.href = targetUrl.href;
      }, 150);
    });
  }

  /* ------------------------------------------------------------------------
     Shared Project Card Renderer (Used by 3D Doors & Complete Catalog)
     ------------------------------------------------------------------------ */
  function createPlaceholderBox(label) {
    const box = document.createElement('div');
    box.className = 'project-card__placeholder';
    box.textContent = label || 'Project preview';
    return box;
  }

  function formatShortDate(isoStr) {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return String(isoStr);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function buildLinkedInShareHref(url, title) {
    const target = url && /^https?:\/\//i.test(url)
      ? url
      : window.location.href;
    const params = new URLSearchParams({ url: target });
    if (title) params.set('title', title);
    return `https://www.linkedin.com/sharing/share-offsite/?${params.toString()}`;
  }

  function createProjectCard(proj, categoryBadge = '') {
    const article = document.createElement('article');
    article.className = 'project-card';

    const media = document.createElement('div');
    media.className = 'project-card__media';

    if (!isPlaceholderValue(proj.image)) {
      const img = document.createElement('img');
      img.src = proj.image;
      img.alt = proj.name || 'Project preview';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.addEventListener('error', () => {
        if (!img.dataset.fallbackTried) {
          img.dataset.fallbackTried = '1';
          img.src = './assets/images/proj-riscv.jpg';
          return;
        }
        media.innerHTML = '';
        media.appendChild(createPlaceholderBox(proj.name));
      });
      media.appendChild(img);
    } else {
      media.appendChild(createPlaceholderBox(proj.name));
    }

    const cardBody = document.createElement('div');
    cardBody.className = 'project-card__body';

    const cardHead = document.createElement('div');
    cardHead.className = 'project-card__head';

    const nameWrap = document.createElement('div');

    if (categoryBadge || proj.githubRepoId || proj.githubStatus === 'archived' || proj.githubStatus === 'deleted_upstream') {
      const badges = document.createElement('div');
      badges.className = 'project-card__badges';

      if (categoryBadge) {
        const badge = document.createElement('span');
        badge.className = 'project-card__badge';
        badge.textContent = categoryBadge;
        badges.appendChild(badge);
      }

      if (proj.githubStatus === 'archived') {
        const st = document.createElement('span');
        st.className = 'project-card__status project-card__status--archived';
        st.textContent = 'Archived on GitHub';
        badges.appendChild(st);
      } else if (proj.githubStatus === 'deleted_upstream') {
        const st = document.createElement('span');
        st.className = 'project-card__status project-card__status--deleted';
        st.textContent = 'Removed on GitHub';
        badges.appendChild(st);
      } else if (proj.githubRepoId) {
        const st = document.createElement('span');
        st.className = 'project-card__status project-card__status--github';
        st.textContent = 'GitHub Synced';
        badges.appendChild(st);
      }

      nameWrap.appendChild(badges);
    }

    const nameEl = document.createElement('h4');
    nameEl.className = 'project-card__name';
    nameEl.textContent = proj.name || '';
    nameWrap.appendChild(nameEl);

    const langs = Array.isArray(proj.languages) ? proj.languages : [];
    const techText = proj.tech || langs.join(' · ');
    if (techText) {
      const techEl = document.createElement('span');
      techEl.className = 'project-card__tech';
      techEl.textContent = techText;
      nameWrap.appendChild(techEl);
    }

    cardHead.appendChild(nameWrap);
    cardBody.appendChild(cardHead);

    if (proj.description) {
      const descEl = document.createElement('p');
      descEl.className = 'project-card__desc';
      descEl.textContent = proj.description;
      cardBody.appendChild(descEl);
    }

    const topics = Array.isArray(proj.topics) ? proj.topics.filter(Boolean).slice(0, 5) : [];
    if (topics.length > 0) {
      const topicRow = document.createElement('div');
      topicRow.className = 'project-card__topics';
      topics.forEach((t) => {
        const chip = document.createElement('span');
        chip.className = 'project-card__topic';
        chip.textContent = t;
        topicRow.appendChild(chip);
      });
      cardBody.appendChild(topicRow);
    }

    const actions = document.createElement('div');
    actions.className = 'project-card__actions';

    if (isSafeHref(proj.repoUrl)) {
      const ghBtn = document.createElement('a');
      ghBtn.className = 'btn btn--ghost btn--xs';
      ghBtn.href = proj.repoUrl;
      ghBtn.target = '_blank';
      ghBtn.rel = 'noopener noreferrer';
      ghBtn.textContent = 'GitHub Repo ↗';
      actions.appendChild(ghBtn);
    }

    const demoTarget = isSafeHref(proj.liveDemoUrl) ? proj.liveDemoUrl : proj.link;
    if (isSafeHref(demoTarget) && demoTarget !== proj.repoUrl) {
      const demoBtn = document.createElement('a');
      demoBtn.className = 'btn btn--primary btn--xs';
      demoBtn.href = demoTarget;
      if (/^https?:\/\//i.test(demoTarget)) {
        demoBtn.target = '_blank';
        demoBtn.rel = 'noopener noreferrer';
        demoBtn.textContent = /linkedin\.com/i.test(demoTarget) ? 'View Credential ↗' : 'Live Demo ↗';
      } else {
        demoBtn.textContent = 'Discuss →';
      }
      actions.appendChild(demoBtn);
    }

    if (actions.children.length > 0) {
      cardBody.appendChild(actions);
    }

    if (proj.githubRepoId || typeof proj.stars === 'number' && proj.githubRepoId || proj.lastUpdated) {
      const metaBar = document.createElement('div');
      metaBar.className = 'project-card__meta-bar';
      const starSpan = document.createElement('span');
      starSpan.textContent = proj.githubRepoId ? `★ ${proj.stars || 0} stars` : 'Portfolio Project';
      const updSpan = document.createElement('span');
      updSpan.textContent = proj.lastUpdated ? `Updated ${formatShortDate(proj.lastUpdated)}` : '';
      metaBar.append(starSpan, updSpan);
      cardBody.appendChild(metaBar);
    }

    article.append(media, cardBody);
    return article;
  }

  /* ------------------------------------------------------------------------
     3. Home Page (Hero + Stats + Multi-Page Directory)
     ------------------------------------------------------------------------ */
  function initHero(hero) {
    if (!hero) return;
    setText('#hero-eyebrow', hero.eyebrow);
    setText('#hero-availability-text', hero.availability);

    const summaryEl = $('#hero-summary');
    if (summaryEl) {
      summaryEl.textContent = hero.summary || '';
      summaryEl.hidden = !hero.summary;
    }

    const photoWrap = $('#hero-photo-wrap');
    const photoEl = $('#hero-photo');
    if (photoWrap && photoEl && !isPlaceholderValue(hero.photo)) {
      photoEl.src = hero.photo;
      photoEl.alt = hero.photoAlt || 'Portrait photo';
      photoWrap.hidden = false;
    }

    const headlineEl = $('#hero-headline');
    if (headlineEl) {
      headlineEl.innerHTML = '';
      const roles =
        Array.isArray(hero.rotatingRoles) && hero.rotatingRoles.length ? hero.rotatingRoles : [''];
      const rawHeadline = hero.headline || '';
      const match = rawHeadline.match(/\[rotating role\]/i);

      const roleSpan = document.createElement('span');
      roleSpan.className = 'role-rotator';
      roleSpan.setAttribute('aria-live', 'polite');
      roleSpan.textContent = roles[0];

      if (match) {
        const idx = match.index;
        headlineEl.appendChild(document.createTextNode(rawHeadline.slice(0, idx)));
        headlineEl.appendChild(roleSpan);
        headlineEl.appendChild(document.createTextNode(rawHeadline.slice(idx + match[0].length)));
      } else {
        headlineEl.textContent = rawHeadline;
        if (roles[0]) {
          headlineEl.appendChild(document.createTextNode(' '));
          headlineEl.appendChild(roleSpan);
        }
      }

      if (roles.length > 1) {
        let roleIdx = 0;
        setInterval(() => {
          roleIdx = (roleIdx + 1) % roles.length;
          if (prefersReducedMotion()) {
            roleSpan.textContent = roles[roleIdx];
            return;
          }
          roleSpan.classList.add('is-swapping');
          setTimeout(() => {
            roleSpan.textContent = roles[roleIdx];
            roleSpan.classList.remove('is-swapping');
          }, 280);
        }, 2800);
      }
    }

    const actionsEl = $('#hero-actions');
    if (actionsEl) {
      actionsEl.innerHTML = '';
      (hero.buttons || []).forEach((btn, index) => {
        const a = document.createElement('a');
        a.className = index === 0 ? 'btn btn--primary' : 'btn btn--ghost';
        const target = btn.target || './contact.html';
        const isDownload = Boolean(btn.download) || /\.pdf(\?|$)/i.test(target);
        a.href = isDownload ? buildResumeDownloadUrl(target) : target;
        if (isDownload) {
          const dlName =
            typeof btn.download === 'string' && btn.download
              ? btn.download
              : 'Mubin_Imran_Jahagirdar_Resume.pdf';
          a.setAttribute('download', dlName);
          a.setAttribute('data-resume-download', 'true');
          a.append(createSvgIcon('download'), document.createTextNode(btn.label || 'Download Resume'));
        } else {
          a.textContent = btn.label || '';
        }
        if (btn.external) {
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
        }
        actionsEl.appendChild(a);
      });
    }
  }

  function initHomePage(data) {
    initHero(data.hero);

    const statsEl = $('#home-stats');
    if (statsEl && data.profile && Array.isArray(data.profile.highlights)) {
      statsEl.innerHTML = '';
      data.profile.highlights.forEach((stat) => {
        statsEl.appendChild(createStatPill(stat.label, stat.value));
      });
    }

    const exploreEl = $('#home-explore');
    if (exploreEl && Array.isArray(data.homeExplore)) {
      exploreEl.innerHTML = '';
      data.homeExplore.forEach((item) => {
        const card = document.createElement('a');
        card.className = 'explore-card reveal';
        card.href = item.href || './index.html';

        const top = document.createElement('div');
        top.className = 'explore-card__top';
        const idx = document.createElement('span');
        idx.className = 'explore-card__index';
        idx.textContent = item.index || '';
        const arrow = document.createElement('span');
        arrow.className = 'explore-card__arrow';
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '→';
        top.append(idx, arrow);

        const body = document.createElement('div');
        const title = document.createElement('h3');
        title.className = 'explore-card__title';
        title.textContent = item.title || '';
        const desc = document.createElement('p');
        desc.className = 'explore-card__desc';
        desc.textContent = item.summary || '';
        body.append(title, desc);

        const cta = document.createElement('span');
        cta.className = 'explore-card__cta';
        cta.textContent = item.cta || 'Explore →';

        card.append(top, body, cta);
        exploreEl.appendChild(card);
      });
    }

    const ctaDesc = $('#home-cta-availability');
    if (ctaDesc) {
      ctaDesc.textContent =
        (data.hero && data.hero.availability) ||
        (data.contact && data.contact.subtitle) ||
        'Open to internships and technical collaborations.';
    }

    const resumeLink = $('#home-resume-download');
    if (resumeLink && data.contact && data.contact.resumeDownload) {
      resumeLink.href = data.contact.resumeDownload;
      if (data.contact.resumeFileName) {
        resumeLink.setAttribute('download', data.contact.resumeFileName);
      }
    }
  }

  /* ------------------------------------------------------------------------
     4. About Page
     ------------------------------------------------------------------------ */
  function initAboutPage(data) {
    const profile = data.profile || {};
    const about = profile.about || {};

    setText('#about-page-subtitle', profile.subtitle);
    setText('#about-summary-title', profile.summaryTitle || 'Professional Summary');
    setText('#about-photo-caption', profile.photoCaption);
    setText('#about-summary', profile.summary);
    setText('#about-availability', about.availability || (data.hero && data.hero.availability));

    const photoEl = $('#about-photo');
    if (photoEl && !isPlaceholderValue(profile.photo)) {
      photoEl.src = profile.photo;
      photoEl.alt = profile.photoAlt || 'Mubin Imran Jahagirdar portrait photo';
    }

    const resumeDl = $('#about-resume-download');
    if (resumeDl && data.contact && data.contact.resumeDownload) {
      resumeDl.href = data.contact.resumeDownload;
      if (data.contact.resumeFileName) {
        resumeDl.setAttribute('download', data.contact.resumeFileName);
      }
    }

    const highlightsEl = $('#about-highlights');
    if (highlightsEl) {
      highlightsEl.innerHTML = '';
      (profile.highlights || []).forEach((stat) => {
        highlightsEl.appendChild(createStatPill(stat.label, stat.value));
      });
    }

    const factsEl = $('#about-facts');
    if (factsEl) {
      factsEl.innerHTML = '';
      (about.facts || []).forEach((fact) => {
        const li = document.createElement('li');
        li.className = 'fact-item';
        const lbl = document.createElement('span');
        lbl.className = 'fact-item__label';
        lbl.textContent = fact.label || '';
        const val = document.createElement('span');
        val.className = 'fact-item__value';
        val.textContent = fact.value || '';
        li.append(lbl, val);
        factsEl.appendChild(li);
      });
    }

    const pillarsEl = $('#about-pillars');
    if (pillarsEl) {
      pillarsEl.innerHTML = '';
      (about.pillars || []).forEach((pillar) => {
        const card = document.createElement('article');
        card.className = 'surface-card pillar-card reveal';

        const idx = document.createElement('span');
        idx.className = 'section-index';
        idx.textContent = pillar.index || '';

        const title = document.createElement('h3');
        title.className = 'pillar-card__title';
        title.textContent = pillar.title || '';

        const desc = document.createElement('p');
        desc.className = 'pillar-card__desc';
        desc.textContent = pillar.description || '';

        card.append(idx, title, desc);
        pillarsEl.appendChild(card);
      });
    }
  }

  /* ------------------------------------------------------------------------
     5. Education Page
     ------------------------------------------------------------------------ */
  function initEducationPage(data) {
    const edu = (data.profile && data.profile.education) || {};

    setText('#edu-period', edu.period || 'Sep 2025 – Present');
    setText('#edu-degree', edu.degree);
    setText('#edu-institution', edu.institution);
    setText('#edu-details', edu.details);
    setText('#edu-sgpa', edu.sgpa || '8.70');
    setText('#edu-cgpa', edu.cgpa || '7.64');

    const courseworkEl = $('#edu-coursework');
    if (courseworkEl) {
      courseworkEl.innerHTML = '';
      (edu.coursework || []).forEach((course) => {
        const chip = document.createElement('span');
        chip.className = 'coursework-chip';
        chip.textContent = course;
        courseworkEl.appendChild(chip);
      });
    }

    const highlightsEl = $('#edu-highlights');
    if (highlightsEl) {
      highlightsEl.innerHTML = '';
      (edu.academicHighlights || []).forEach((item) => {
        const card = document.createElement('article');
        card.className = 'surface-card milestone-card reveal';

        const badge = document.createElement('span');
        badge.className = 'milestone-card__badge';
        badge.textContent = item.badge || '';

        const title = document.createElement('h3');
        title.className = 'pillar-card__title';
        title.textContent = item.title || '';

        const desc = document.createElement('p');
        desc.className = 'pillar-card__desc';
        desc.textContent = item.description || '';

        card.append(badge, title, desc);
        highlightsEl.appendChild(card);
      });
    }
  }

  /* ------------------------------------------------------------------------
     6. Technical Skills Page
     ------------------------------------------------------------------------ */
  function initSkillsPage(data) {
    const groups = (data.profile && Array.isArray(data.profile.skills)) ? data.profile.skills : [];
    const filterBar = $('#skills-filter-bar');
    const showcase = $('#skills-showcase');
    const countEl = $('#skills-count');

    const resumeDl = $('#skills-resume-download');
    if (resumeDl && data.contact && data.contact.resumeDownload) {
      resumeDl.href = data.contact.resumeDownload;
      if (data.contact.resumeFileName) {
        resumeDl.setAttribute('download', data.contact.resumeFileName);
      }
    }

    const totalSkills = groups.reduce(
      (sum, g) => sum + (Array.isArray(g.items) ? g.items.length : 0),
      0
    );

    function renderSkills(activeCat) {
      const visibleGroups =
        activeCat === 'All' ? groups : groups.filter((g) => g.category === activeCat);

      if (countEl) {
        const visibleCount = visibleGroups.reduce(
          (sum, g) => sum + (Array.isArray(g.items) ? g.items.length : 0),
          0
        );
        countEl.textContent =
          activeCat === 'All'
            ? `${groups.length} skill domains · ${totalSkills} technical competencies`
            : `${activeCat} · ${visibleCount} competencies`;
      }

      if (!showcase) return;
      showcase.innerHTML = '';

      visibleGroups.forEach((group) => {
        const card = document.createElement('article');
        card.className = 'surface-card skill-detail-card';

        const head = document.createElement('div');
        head.className = 'skill-detail-card__head';

        const title = document.createElement('h3');
        title.className = 'skill-detail-card__title';
        title.textContent = group.category || '';

        const items = Array.isArray(group.items) ? group.items : [];
        const badge = document.createElement('span');
        badge.className = 'skill-detail-card__count';
        badge.textContent = items.length === 1 ? '1 skill' : `${items.length} skills`;
        head.append(title, badge);

        card.appendChild(head);

        if (group.summary) {
          const sumEl = document.createElement('p');
          sumEl.className = 'skill-detail-card__summary';
          sumEl.textContent = group.summary;
          card.appendChild(sumEl);
        }

        const tagsWrap = document.createElement('div');
        tagsWrap.className = 'skill-group__tags';
        items.forEach((skillName) => {
          const tag = document.createElement('span');
          tag.className = 'skill-tag';
          tag.textContent = skillName;
          tagsWrap.appendChild(tag);
        });
        card.appendChild(tagsWrap);

        if (Array.isArray(group.appliedIn) && group.appliedIn.length > 0) {
          const appliedRow = document.createElement('div');
          appliedRow.className = 'skill-detail-card__applied';
          const lbl = document.createElement('span');
          lbl.textContent = 'Applied in:';
          appliedRow.appendChild(lbl);

          group.appliedIn.forEach((ref) => {
            const pill = document.createElement('span');
            pill.className = 'skill-applied-pill';
            pill.textContent = ref;
            appliedRow.appendChild(pill);
          });
          card.appendChild(appliedRow);
        }

        showcase.appendChild(card);
      });
    }

    const categories = ['All', ...groups.map((g) => g.category).filter(Boolean)];
    createFilterBar(filterBar, categories, 'All', renderSkills);
    renderSkills('All');
  }

  /* ------------------------------------------------------------------------
     7. Projects Page (3D Swipe Doors + Complete Filterable Catalog)
     ------------------------------------------------------------------------ */
  function initServices(services) {
    if (!services) return;
    setText('#services-heading', services.heading || 'Pick a door');

    const viewport = $('#doors-viewport');
    const track = $('#doors-track');
    const prevBtn = $('#doors-prev');
    const nextBtn = $('#doors-next');
    const skillStage = $('#skill-stage');
    const skillBack = $('#skill-back');
    const skillTitle = $('#skill-stage-title');
    const skillSummary = $('#skill-stage-summary');
    const skillCount = $('#skill-stage-count');
    const skillProjects = $('#skill-projects');

    if (!viewport || !track || !skillStage || !skillProjects) return;

    const items = Array.isArray(services.items) ? services.items : [];
    let activeDoorCard = null;
    let activeDoorButton = null;
    let openTimer = null;
    let isPointerDown = false;
    let wasDragging = false;
    let startX = 0;
    let startScrollLeft = 0;

    track.innerHTML = '';

    items.forEach((item, index) => {
      const projects = Array.isArray(item.projects) ? item.projects : [];
      const card = document.createElement('div');
      card.className = 'door-card';
      card.setAttribute('role', 'listitem');

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'door-frame';
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-controls', 'skill-stage');

      const interior = document.createElement('div');
      interior.className = 'door-interior';
      interior.setAttribute('aria-hidden', 'true');
      interior.innerHTML = '<span>Entering</span><strong></strong>';
      interior.querySelector('strong').textContent = item.title || '';

      const leaf = document.createElement('div');
      leaf.className = 'door-leaf';

      const top = document.createElement('div');
      top.className = 'door-leaf__top';
      const idxSpan = document.createElement('span');
      idxSpan.className = 'door-leaf__index';
      idxSpan.textContent = String(index + 1).padStart(2, '0');
      const countSpan = document.createElement('span');
      countSpan.className = 'door-leaf__count';
      countSpan.textContent = projects.length === 1 ? '1 project' : `${projects.length} projects`;
      top.append(idxSpan, countSpan);

      const body = document.createElement('div');
      body.className = 'door-leaf__body';
      const titleEl = document.createElement('h3');
      titleEl.className = 'door-leaf__title';
      titleEl.textContent = item.title || '';
      const summaryEl = document.createElement('p');
      summaryEl.className = 'door-leaf__summary';
      summaryEl.textContent = item.summary || '';
      body.append(titleEl, summaryEl);

      const footer = document.createElement('div');
      footer.className = 'door-leaf__footer';
      const actionSpan = document.createElement('span');
      actionSpan.className = 'door-leaf__action';
      actionSpan.textContent = 'Open door →';
      const handle = document.createElement('span');
      handle.className = 'door-leaf__handle';
      handle.setAttribute('aria-hidden', 'true');
      footer.append(actionSpan, handle);

      leaf.append(top, body, footer);
      btn.append(interior, leaf);
      card.appendChild(btn);
      track.appendChild(card);

      btn.addEventListener('click', () => {
        if (wasDragging) return;
        openDoor(item, card, btn);
      });
    });

    function renderSkillPage(item) {
      const projects = Array.isArray(item.projects) ? item.projects : [];
      if (skillTitle) skillTitle.textContent = item.title || '';
      if (skillSummary) skillSummary.textContent = item.summary || '';
      if (skillCount) {
        skillCount.textContent =
          projects.length === 1 ? '1 featured project' : `${projects.length} featured projects`;
      }

      skillProjects.innerHTML = '';

      if (projects.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'projects-empty';
        empty.textContent =
          'No published case studies in this room yet — reach out via the contact page to request private work samples.';
        skillProjects.appendChild(empty);
      } else {
        projects.forEach((proj) => {
          skillProjects.appendChild(createProjectCard(proj));
        });
      }

      skillStage.hidden = false;
      skillStage.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'nearest',
      });
      if (skillBack) skillBack.focus({ preventScroll: true });
    }

    function openDoor(item, card, btn) {
      clearTimeout(openTimer);

      if (activeDoorCard && activeDoorCard !== card) {
        activeDoorCard.classList.remove('is-opening');
        if (activeDoorButton) activeDoorButton.setAttribute('aria-expanded', 'false');
      }

      activeDoorCard = card;
      activeDoorButton = btn;
      card.classList.add('is-opening');
      btn.setAttribute('aria-expanded', 'true');

      const delay = prefersReducedMotion() ? 0 : 560;
      openTimer = setTimeout(() => {
        renderSkillPage(item);
      }, delay);
    }

    function closeSkillStage() {
      clearTimeout(openTimer);
      skillStage.hidden = true;
      if (activeDoorCard) activeDoorCard.classList.remove('is-opening');
      if (activeDoorButton) {
        activeDoorButton.setAttribute('aria-expanded', 'false');
        activeDoorButton.focus();
      }
      activeDoorCard = null;
      activeDoorButton = null;
    }

    if (skillBack) skillBack.addEventListener('click', closeSkillStage);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !skillStage.hidden) {
        closeSkillStage();
      }
    });

    const scrollByCard = (dir) => {
      const firstCard = $('.door-card', track);
      const step = firstCard ? firstCard.getBoundingClientRect().width + 20 : 340;
      viewport.scrollBy({
        left: dir * step,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
    };

    if (prevBtn) prevBtn.addEventListener('click', () => scrollByCard(-1));
    if (nextBtn) nextBtn.addEventListener('click', () => scrollByCard(1));

    viewport.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      isPointerDown = true;
      wasDragging = false;
      startX = e.clientX;
      startScrollLeft = viewport.scrollLeft;
    });

    window.addEventListener('pointermove', (e) => {
      if (!isPointerDown) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 6) {
        wasDragging = true;
        viewport.classList.add('is-dragging');
        viewport.scrollLeft = startScrollLeft - dx;
      }
    });

    window.addEventListener('pointerup', () => {
      if (!isPointerDown) return;
      isPointerDown = false;
      viewport.classList.remove('is-dragging');
      setTimeout(() => {
        wasDragging = false;
      }, 40);
    });
  }

  function initProjectsCatalog(services) {
    const filterBar = $('#projects-filter-bar');
    const langBar = $('#projects-lang-bar');
    const grid = $('#all-projects-grid');
    const metaEl = $('#projects-catalog-meta');
    if (!grid || !services) return;

    const categories = Array.isArray(services.items) ? services.items : [];
    const allEntries = [];
    const langSet = new Set();

    categories.forEach((group) => {
      (group.projects || []).forEach((proj) => {
        const langs = new Set(Array.isArray(proj.languages) ? proj.languages : []);
        String(proj.tech || '')
          .split('·')
          .map((s) => s.trim())
          .forEach((tok) => {
            if (['C', 'C++', 'JavaScript', 'TypeScript', 'HTML', 'CSS', 'Python'].includes(tok)) {
              langs.add(tok);
            }
          });
        langs.forEach((l) => langSet.add(l));
        allEntries.push({
          category: group.title || 'Other',
          langs: Array.from(langs),
          project: proj,
        });
      });
    });

    let activeCategory = 'All';
    let activeLanguage = 'All';

    function renderCatalog() {
      const filtered = allEntries.filter((entry) => {
        const catMatch = activeCategory === 'All' || entry.category === activeCategory;
        const langMatch = activeLanguage === 'All' || entry.langs.includes(activeLanguage);
        return catMatch && langMatch;
      });

      if (metaEl) {
        metaEl.textContent = `Showing ${filtered.length} of ${allEntries.length} projects & repositories`;
      }

      grid.innerHTML = '';
      if (filtered.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'projects-empty';
        empty.textContent = 'No projects match the selected track and language filters.';
        grid.appendChild(empty);
        return;
      }

      filtered.forEach((entry) => {
        grid.appendChild(createProjectCard(entry.project, entry.category));
      });
    }

    const filterOptions = ['All', ...categories.map((c) => c.title).filter(Boolean)];
    createFilterBar(filterBar, filterOptions, 'All', (cat) => {
      activeCategory = cat;
      renderCatalog();
    });

    const langOptions = ['All', ...Array.from(langSet)];
    createFilterBar(langBar, langOptions, 'All', (lang) => {
      activeLanguage = lang;
      renderCatalog();
    });

    renderCatalog();
  }

  function initProjectsPage(data) {
    initServices(data.services);
    initProjectsCatalog(data.services);
  }

  /* ------------------------------------------------------------------------
     8. Certificates & Achievements Page
     ------------------------------------------------------------------------ */
  function initCertificatesPage(data) {
    const profile = data.profile || {};
    const certs = Array.isArray(profile.certifications) ? profile.certifications : [];
    const achievements = Array.isArray(profile.achievements) ? profile.achievements : [];

    const resumeDl = $('#certs-resume-download');
    if (resumeDl && data.contact && data.contact.resumeDownload) {
      resumeDl.href = data.contact.resumeDownload;
      if (data.contact.resumeFileName) {
        resumeDl.setAttribute('download', data.contact.resumeFileName);
      }
    }

    const kpisEl = $('#certs-kpis');
    if (kpisEl) {
      kpisEl.innerHTML = '';
      const gradeACount = certs.filter((c) => /grade\s*a/i.test(c.issuer || '')).length;
      const aiCount = certs.filter((c) => c.category === 'AI & BFSI').length;
      const secCount = certs.filter((c) => c.category === 'Cybersecurity').length;

      kpisEl.append(
        createStatPill('Verified Credentials', String(certs.length)),
        createStatPill('Grade A Distinctions', String(gradeACount)),
        createStatPill('AI & BFSI Programs', String(aiCount)),
        createStatPill('Security Workshops', String(secCount))
      );
    }

    const filterBar = $('#certs-filter-bar');
    const certsList = $('#certs-list');
    const countEl = $('#certs-count');

    function renderCerts(selectedCategory) {
      const visible =
        selectedCategory === 'All'
          ? certs
          : certs.filter((cert) => cert.category === selectedCategory);

      if (countEl) {
        countEl.textContent =
          selectedCategory === 'All'
            ? `${visible.length} verified certificates & training programs`
            : `${selectedCategory} · ${visible.length} ${
                visible.length === 1 ? 'credential' : 'credentials'
              }`;
      }

      if (!certsList) return;
      certsList.innerHTML = '';

      visible.forEach((cert) => {
        const li = document.createElement('li');
        li.className = 'cert-card';

        if (cert.category || cert.date) {
          const metaRow = document.createElement('div');
          metaRow.className = 'cert-card__meta-row';
          if (cert.category) {
            const badge = document.createElement('span');
            badge.className = 'cert-card__badge';
            badge.textContent = cert.category;
            metaRow.appendChild(badge);
          }
          if (cert.date) {
            const date = document.createElement('span');
            date.className = 'cert-card__date';
            date.textContent = cert.date;
            metaRow.appendChild(date);
          }
          li.appendChild(metaRow);
        }

        const title = document.createElement('h3');
        title.className = 'cert-card__title';
        title.textContent = cert.title || '';
        li.appendChild(title);

        if (cert.issuer) {
          const issuer = document.createElement('p');
          issuer.className = 'cert-card__issuer';
          issuer.textContent = cert.issuer;
          li.appendChild(issuer);
        }

        if (cert.detail) {
          const detail = document.createElement('p');
          detail.className = 'cert-card__detail';
          detail.textContent = cert.detail;
          li.appendChild(detail);
        }

        if (cert.credentialId) {
          const credId = document.createElement('p');
          credId.className = 'cert-card__credential';
          credId.textContent = `Credential ID: ${cert.credentialId}`;
          li.appendChild(credId);
        }

        if (cert.fileUrl && cert.fileType === 'image') {
          const prev = document.createElement('div');
          prev.className = 'cert-card__preview';
          const img = document.createElement('img');
          img.src = cert.fileUrl;
          img.alt = `${cert.title} certificate preview`;
          img.loading = 'lazy';
          prev.appendChild(img);
          li.appendChild(prev);
        }

        const actions = document.createElement('div');
        actions.className = 'cert-card__actions';

        const viewHref = isSafeHref(cert.fileUrl)
          ? cert.fileUrl
          : isSafeHref(cert.credentialUrl)
            ? cert.credentialUrl
            : '';

        if (viewHref) {
          const viewBtn = document.createElement('a');
          viewBtn.className = 'btn btn--primary btn--xs';
          viewBtn.href = viewHref;
          viewBtn.target = '_blank';
          viewBtn.rel = 'noopener noreferrer';
          viewBtn.textContent = 'View Certificate ↗';
          actions.appendChild(viewBtn);
        }

        if (isSafeHref(cert.credentialUrl) && cert.credentialUrl !== viewHref) {
          const verifyBtn = document.createElement('a');
          verifyBtn.className = 'btn btn--ghost btn--xs';
          verifyBtn.href = cert.credentialUrl;
          verifyBtn.target = '_blank';
          verifyBtn.rel = 'noopener noreferrer';
          verifyBtn.textContent = 'Verify Credential ↗';
          actions.appendChild(verifyBtn);
        }

        const shareBtn = document.createElement('a');
        shareBtn.className = 'btn btn--ghost btn--xs';
        shareBtn.href = buildLinkedInShareHref(
          cert.credentialUrl || 'https://mubinjahagirdar.github.io/Mubin-portfolio./certificates.html',
          `${cert.title} — ${cert.issuer}`
        );
        shareBtn.target = '_blank';
        shareBtn.rel = 'noopener noreferrer';
        shareBtn.textContent = 'Share on LinkedIn ↗';
        actions.appendChild(shareBtn);

        li.appendChild(actions);
        certsList.appendChild(li);
      });
    }

    const uniqueCats = [];
    certs.forEach((c) => {
      if (c.category && !uniqueCats.includes(c.category)) uniqueCats.push(c.category);
    });
    createFilterBar(filterBar, ['All', ...uniqueCats], 'All', renderCerts);
    renderCerts('All');

    const achievementsEl = $('#achievements-list');
    if (achievementsEl) {
      achievementsEl.innerHTML = '';
      achievements.forEach((item) => {
        const card = document.createElement('article');
        card.className = 'surface-card milestone-card reveal';

        const badge = document.createElement('span');
        badge.className = 'milestone-card__badge';
        badge.textContent = item.badge || '';

        const title = document.createElement('h3');
        title.className = 'pillar-card__title';
        title.textContent = item.title || '';

        const meta = document.createElement('p');
        meta.className = 'cert-card__issuer';
        meta.textContent = item.meta || '';

        const desc = document.createElement('p');
        desc.className = 'pillar-card__desc';
        desc.textContent = item.description || '';

        card.append(badge, title, meta, desc);
        achievementsEl.appendChild(card);
      });
    }
  }

  function initAchievementsPage(data) {
    const profile = data.profile || {};
    const achievements = Array.isArray(profile.achievements) ? profile.achievements : [];
    const certs = Array.isArray(profile.certifications) ? profile.certifications : [];

    const kpisEl = $('#achievements-kpis');
    if (kpisEl) {
      kpisEl.innerHTML = '';
      const gradeACount = achievements.filter((a) => /grade\s*a/i.test(`${a.badge} ${a.title}`)).length;
      const edu = profile.education || {};
      kpisEl.append(
        createStatPill('Achievements', String(achievements.length)),
        createStatPill('Grade A Honors', String(gradeACount)),
        createStatPill('Sem III SGPA', edu.sgpa || '8.70'),
        createStatPill('Verified Certs', String(certs.length))
      );
    }

    setText('#achievements-count', `${achievements.length} documented honors & milestones`);

    const listEl = $('#achievements-page-list');
    if (listEl) {
      listEl.innerHTML = '';
      achievements.forEach((item) => {
        const card = document.createElement('article');
        card.className = 'surface-card milestone-card reveal';

        const badge = document.createElement('span');
        badge.className = 'milestone-card__badge';
        badge.textContent = item.badge || 'Achievement';

        const title = document.createElement('h3');
        title.className = 'pillar-card__title';
        title.textContent = item.title || '';

        const meta = document.createElement('p');
        meta.className = 'cert-card__issuer';
        meta.textContent = [item.meta, item.date].filter(Boolean).join(' · ');

        const desc = document.createElement('p');
        desc.className = 'pillar-card__desc';
        desc.textContent = item.description || '';

        const actions = document.createElement('div');
        actions.className = 'achievement-card__actions';
        const shareBtn = document.createElement('a');
        shareBtn.className = 'btn btn--ghost btn--xs';
        shareBtn.href = buildLinkedInShareHref(
          item.link || 'https://mubinjahagirdar.github.io/Mubin-portfolio./achievements.html',
          item.title
        );
        shareBtn.target = '_blank';
        shareBtn.rel = 'noopener noreferrer';
        shareBtn.textContent = 'Share on LinkedIn ↗';
        actions.appendChild(shareBtn);

        card.append(badge, title, meta, desc, actions);
        listEl.appendChild(card);
      });
    }
  }

  /* ------------------------------------------------------------------------
     9. Experience & Journey Page (Spotlights + Rolling Year Digits Timeline)
     ------------------------------------------------------------------------ */
  function extractSortYear(periodStr) {
    const text = String(periodStr || '');
    if (/(present|current|now)/i.test(text)) {
      return new Date().getFullYear() + 0.5;
    }
    const matches = text.match(/\b(19|20)\d{2}\b/g);
    if (!matches || !matches.length) return -Infinity;
    return Math.max(...matches.map(Number));
  }

  function extractDisplayYear(periodStr) {
    const text = String(periodStr || '');
    const matches = text.match(/\b(19|20)\d{2}\b/g);
    if (!matches || !matches.length) return null;
    return matches[matches.length - 1];
  }

  function initJourney(journey) {
    if (!journey) return;
    setText('#journey-heading', journey.heading || 'How I got here');

    const digitsWrap = $('#year-digits');
    const periodCaption = $('#year-period-caption');
    const listEl = $('#journey-list');
    if (!digitsWrap || !periodCaption || !listEl) return;

    const ribbons = [];
    digitsWrap.innerHTML = '';
    for (let i = 0; i < 4; i += 1) {
      const slot = document.createElement('span');
      slot.className = 'digit-slot';

      const ribbon = document.createElement('span');
      ribbon.className = 'digit-ribbon';
      ribbon.style.setProperty('--digit-index', '10');

      for (let d = 0; d <= 9; d += 1) {
        const s = document.createElement('span');
        s.textContent = String(d);
        ribbon.appendChild(s);
      }
      const dash = document.createElement('span');
      dash.textContent = '—';
      ribbon.appendChild(dash);

      slot.appendChild(ribbon);
      digitsWrap.appendChild(slot);
      ribbons.push(ribbon);
    }

    function setRollingYear(yearStr, captionText) {
      const chars = yearStr && /^\d{4}$/.test(yearStr) ? yearStr.split('') : ['—', '—', '—', '—'];
      ribbons.forEach((ribbon, idx) => {
        const ch = chars[idx];
        const indexVal = ch === '—' ? 10 : Number(ch);
        ribbon.style.setProperty('--digit-index', String(indexVal));
      });
      periodCaption.textContent = captionText || '';
    }

    const rawItems = Array.isArray(journey.items) ? [...journey.items] : [];
    const items =
      journey.order === 'newest_first'
        ? rawItems
            .map((item, idx) => ({ item, idx, sortYear: extractSortYear(item.period) }))
            .sort((a, b) => {
              if (a.sortYear === b.sortYear) return a.idx - b.idx;
              return b.sortYear - a.sortYear;
            })
            .map((entry) => entry.item)
        : rawItems;

    listEl.innerHTML = '';
    const cardEls = [];

    items.forEach((item, index) => {
      const li = document.createElement('li');
      li.className = 'journey-item reveal';
      li.dataset.year = extractDisplayYear(item.period) || '';
      li.dataset.period = item.period || '';
      if (index === 0) li.classList.add('is-active');

      const periodEl = document.createElement('span');
      periodEl.className = 'journey-item__period';
      periodEl.textContent = item.period || '';

      const roleEl = document.createElement('h3');
      roleEl.className = 'journey-item__role';
      roleEl.textContent = item.role || '';

      const orgEl = document.createElement('p');
      orgEl.className = 'journey-item__org';
      orgEl.textContent = item.organisation || '';

      const pointsUl = document.createElement('ul');
      pointsUl.className = 'journey-item__points';
      (item.points || []).forEach((pt) => {
        const ptLi = document.createElement('li');
        ptLi.textContent = pt;
        pointsUl.appendChild(ptLi);
      });

      li.append(periodEl, roleEl, orgEl, pointsUl);
      listEl.appendChild(li);
      cardEls.push(li);
    });

    if (cardEls.length > 0) {
      setRollingYear(cardEls[0].dataset.year, cardEls[0].dataset.period);
    }

    let ticking = false;
    function syncActiveMilestone() {
      ticking = false;
      if (!cardEls.length) return;
      const targetY = window.innerHeight * 0.42;
      let closest = cardEls[0];
      let minDistance = Infinity;

      cardEls.forEach((el) => {
        const rect = el.getBoundingClientRect();
        const center = rect.top + rect.height / 2;
        const dist = Math.abs(center - targetY);
        if (dist < minDistance) {
          minDistance = dist;
          closest = el;
        }
      });

      cardEls.forEach((el) => el.classList.toggle('is-active', el === closest));
      setRollingYear(closest.dataset.year, closest.dataset.period);
    }

    window.addEventListener(
      'scroll',
      () => {
        if (!ticking) {
          ticking = true;
          requestAnimationFrame(syncActiveMilestone);
        }
      },
      { passive: true }
    );
  }

  function initExperiencePage(data) {
    const journey = data.journey || {};
    const spotlightsEl = $('#experience-spotlights');
    if (spotlightsEl) {
      spotlightsEl.innerHTML = '';
      (journey.spotlights || []).forEach((spot) => {
        const card = document.createElement('article');
        card.className = 'surface-card spotlight-card reveal';

        const top = document.createElement('div');
        top.className = 'spotlight-card__top';

        const type = document.createElement('span');
        type.className = 'spotlight-card__type';
        type.textContent = spot.type || '';

        const period = document.createElement('span');
        period.className = 'spotlight-card__period';
        period.textContent = spot.period || '';
        top.append(type, period);

        const title = document.createElement('h3');
        title.className = 'spotlight-card__title';
        title.textContent = spot.title || '';

        const org = document.createElement('p');
        org.className = 'spotlight-card__org';
        org.textContent = spot.organisation || '';

        const summary = document.createElement('p');
        summary.className = 'spotlight-card__summary';
        summary.textContent = spot.summary || '';

        card.append(top, title, org, summary);
        spotlightsEl.appendChild(card);
      });
    }

    initJourney(journey);
  }

  /* ------------------------------------------------------------------------
     10. Contact Page (Methods, Resume, Socials, Quick Form & 5-Step Wizard)
     ------------------------------------------------------------------------ */
  function createContactMethodCard({ iconKind, label, value, href, external = false, copyValue = '' }) {
    const row = document.createElement('div');
    row.className = 'contact-method-card';

    const mainLink = document.createElement('a');
    mainLink.className = 'contact-method-card__main';
    mainLink.href = href;
    if (external) {
      mainLink.target = '_blank';
      mainLink.rel = 'noopener noreferrer';
    }

    const iconBox = document.createElement('span');
    iconBox.className = 'contact-method-card__icon';
    iconBox.appendChild(createSvgIcon(iconKind));

    const textWrap = document.createElement('span');
    textWrap.className = 'contact-method-card__text';
    const lbl = document.createElement('span');
    lbl.className = 'contact-method-card__label';
    lbl.textContent = label;
    const val = document.createElement('span');
    val.className = 'contact-method-card__value';
    val.textContent = value;
    textWrap.append(lbl, val);

    mainLink.append(iconBox, textWrap);
    row.appendChild(mainLink);

    const actions = document.createElement('div');
    actions.className = 'contact-method-card__actions';

    if (copyValue) {
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn btn--ghost btn--sm';
      copyBtn.textContent = 'Copy';
      copyBtn.setAttribute('aria-label', `Copy ${label}`);
      copyTextWithFeedback(copyBtn, copyValue, 'Copy');
      actions.appendChild(copyBtn);
    } else {
      const extSpan = document.createElement('span');
      extSpan.className = 'contact-method-card__ext';
      extSpan.setAttribute('aria-hidden', 'true');
      extSpan.textContent = external ? '↗' : '→';
      actions.appendChild(extSpan);
    }

    row.appendChild(actions);
    return row;
  }

  function initContactTabs() {
    const tabQuick = $('#tab-quick');
    const tabWizard = $('#tab-wizard');
    const panelQuick = $('#quick-contact-panel');
    const panelWizard = $('#wizard-panel');
    if (!tabQuick || !tabWizard || !panelQuick || !panelWizard) return;

    function selectTab(mode) {
      const isQuick = mode === 'quick';
      tabQuick.setAttribute('aria-selected', String(isQuick));
      tabWizard.setAttribute('aria-selected', String(!isQuick));
      panelQuick.hidden = !isQuick;
      panelWizard.hidden = isQuick;
    }

    tabQuick.addEventListener('click', () => selectTab('quick'));
    tabWizard.addEventListener('click', () => selectTab('wizard'));

    [tabQuick, tabWizard].forEach((tab) => {
      tab.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          const next = tab === tabQuick ? tabWizard : tabQuick;
          next.click();
          next.focus();
        }
      });
    });
  }

  function initQuickContactForm(emailRecipient) {
    const form = $('#quick-form');
    const nameInput = $('#quick-name');
    const emailInput = $('#quick-email');
    const topicSelect = $('#quick-topic');
    const msgInput = $('#quick-message');
    const errorEl = $('#quick-error');
    const doneEl = $('#quick-done');
    const summaryEl = $('#quick-summary');
    const mailtoLink = $('#quick-mailto-fallback');
    const copyBtn = $('#quick-copy-brief');
    const resetBtn = $('#quick-reset');

    if (!form) return;

    const showErr = (msg) => {
      if (errorEl) {
        errorEl.textContent = msg;
        errorEl.hidden = false;
      }
    };
    const clearErr = () => {
      if (errorEl) {
        errorEl.textContent = '';
        errorEl.hidden = true;
      }
    };

    [nameInput, emailInput, msgInput].forEach((el) => {
      if (el) el.addEventListener('input', clearErr);
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      clearErr();

      const name = (nameInput && nameInput.value.trim()) || '';
      const senderEmail = (emailInput && emailInput.value.trim()) || '';
      const topic = (topicSelect && topicSelect.value) || 'Portfolio Inquiry';
      const message = (msgInput && msgInput.value.trim()) || '';

      if (!name) {
        showErr('Please enter your name.');
        if (nameInput) nameInput.focus();
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail)) {
        showErr('Please enter a valid email address.');
        if (emailInput) emailInput.focus();
        return;
      }
      if (message.length < 5) {
        showErr('Please write a brief message.');
        if (msgInput) msgInput.focus();
        return;
      }

      const subject = `${topic} — ${name}`;
      const bodyText = [
        `Name: ${name}`,
        `Email: ${senderEmail}`,
        `Topic: ${topic}`,
        '',
        message,
      ].join('\n');

      const recipient = isPlaceholderValue(emailRecipient) ? '' : emailRecipient.trim();
      const mailtoHref = `mailto:${recipient}?subject=${encodeURIComponent(
        subject
      )}&body=${encodeURIComponent(bodyText)}`;

      if (summaryEl) summaryEl.textContent = bodyText;
      if (mailtoLink) mailtoLink.href = mailtoHref;
      form.hidden = true;
      if (doneEl) doneEl.hidden = false;
      window.location.href = mailtoHref;
    });

    if (copyBtn && summaryEl) {
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(summaryEl.textContent);
          copyBtn.textContent = 'Copied';
          setTimeout(() => {
            copyBtn.textContent = 'Copy message';
          }, 1800);
        } catch {
          copyBtn.textContent = 'Copy failed';
        }
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        form.reset();
        clearErr();
        if (doneEl) doneEl.hidden = true;
        form.hidden = false;
        if (nameInput) nameInput.focus();
      });
    }
  }

  function initWizardContactForm(contact, services, emailValue) {
    const formEl = $('#contact-form');
    const screenEl = $('#wizard-screen');
    const counterEl = $('#wizard-step-counter');
    const progressEl = $('#wizard-progress-bar');
    const errorEl = $('#wizard-error');
    const prevBtn = $('#wizard-prev');
    const nextBtn = $('#wizard-next');
    const submitBtn = $('#wizard-submit');

    const doneEl = $('#wizard-done');
    const summaryEl = $('#wizard-summary');
    const fallbackLink = $('#wizard-mailto-fallback');
    const copyBriefBtn = $('#wizard-copy-brief');
    const resetBtn = $('#wizard-reset');

    if (!formEl || !screenEl) return;

    const steps =
      contact.form && Array.isArray(contact.form.steps) && contact.form.steps.length === 5
        ? contact.form.steps
        : [
            'What do you need?',
            'Project details',
            'Budget',
            'Timeline',
            'Your name and email',
          ];

    const serviceOptions = (services && Array.isArray(services.items) ? services.items : [])
      .map((item) => item.title)
      .filter(Boolean);
    if (!serviceOptions.includes('General consultation')) {
      serviceOptions.push('General consultation');
    }

    const state = {
      need: '',
      details: '',
      budget: '',
      timeline: '',
      name: '',
      email: '',
    };

    let currentStep = 0;

    function showError(msg) {
      if (!errorEl) return;
      errorEl.textContent = msg;
      errorEl.hidden = false;
    }

    function clearError() {
      if (!errorEl) return;
      errorEl.textContent = '';
      errorEl.hidden = true;
    }

    function createChipSelector(options, selectedValue, onSelect) {
      const grid = document.createElement('div');
      grid.className = 'choice-grid';

      options.forEach((opt) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'choice-chip';
        chip.textContent = opt;
        chip.setAttribute('aria-pressed', String(selectedValue === opt));
        chip.addEventListener('click', () => {
          $$('.choice-chip', grid).forEach((c) => c.setAttribute('aria-pressed', 'false'));
          chip.setAttribute('aria-pressed', 'true');
          onSelect(opt);
          clearError();
        });
        grid.appendChild(chip);
      });

      return grid;
    }

    function renderStep(focusInput = false) {
      clearError();
      const total = steps.length;
      if (counterEl) counterEl.textContent = `Step ${currentStep + 1} of ${total}`;
      if (progressEl) progressEl.style.width = `${((currentStep + 1) / total) * 100}%`;

      if (prevBtn) prevBtn.hidden = currentStep === 0;
      if (nextBtn) nextBtn.hidden = currentStep === total - 1;
      if (submitBtn) submitBtn.hidden = currentStep !== total - 1;

      screenEl.innerHTML = '';
      const question = document.createElement('h3');
      question.className = 'wizard__question';
      question.textContent = steps[currentStep];
      screenEl.appendChild(question);

      let focusTarget = null;

      if (currentStep === 0) {
        const customWrap = document.createElement('div');
        customWrap.className = 'field-group';
        const label = document.createElement('label');
        label.className = 'field-label';
        label.setAttribute('for', 'step-need-custom');
        label.textContent = 'Or describe a custom focus';

        const customInput = document.createElement('input');
        customInput.id = 'step-need-custom';
        customInput.className = 'field-input';
        customInput.type = 'text';
        customInput.placeholder = 'Type what you are looking to build';
        if (state.need && !serviceOptions.includes(state.need)) {
          customInput.value = state.need;
        }

        const chips = createChipSelector(serviceOptions, state.need, (val) => {
          state.need = val;
          customInput.value = '';
        });

        customInput.addEventListener('input', () => {
          state.need = customInput.value.trim();
          $$('.choice-chip', chips).forEach((c) => c.setAttribute('aria-pressed', 'false'));
          clearError();
        });

        customWrap.append(label, customInput);
        screenEl.append(chips, customWrap);
        focusTarget = chips.querySelector('.choice-chip') || customInput;
      } else if (currentStep === 1) {
        const wrap = document.createElement('div');
        wrap.className = 'field-group';
        const label = document.createElement('label');
        label.className = 'field-label';
        label.setAttribute('for', 'step-details');
        label.textContent = 'Goals, scope, or key deliverables';

        const textarea = document.createElement('textarea');
        textarea.id = 'step-details';
        textarea.className = 'field-textarea';
        textarea.placeholder = 'Share a few lines about what you want to achieve...';
        textarea.value = state.details;
        textarea.addEventListener('input', () => {
          state.details = textarea.value;
          clearError();
        });

        wrap.append(label, textarea);
        screenEl.appendChild(wrap);
        focusTarget = textarea;
      } else if (currentStep === 2) {
        const budgets = [
          'Internship / Academic',
          'Under $1,000',
          '$1,000 – $3,000',
          '$3,000+',
          'Open to discuss',
        ];
        const chips = createChipSelector(budgets, state.budget, (val) => {
          state.budget = val;
        });
        screenEl.appendChild(chips);
        focusTarget = chips.querySelector('.choice-chip');
      } else if (currentStep === 3) {
        const timelines = [
          'ASAP (2–4 weeks)',
          '1–2 months',
          '3+ months',
          'Flexible schedule',
        ];
        const chips = createChipSelector(timelines, state.timeline, (val) => {
          state.timeline = val;
        });
        screenEl.appendChild(chips);
        focusTarget = chips.querySelector('.choice-chip');
      } else if (currentStep === 4) {
        const row = document.createElement('div');
        row.className = 'wizard__two-col';

        const nameGroup = document.createElement('div');
        nameGroup.className = 'field-group';
        const nameLabel = document.createElement('label');
        nameLabel.className = 'field-label';
        nameLabel.setAttribute('for', 'step-name');
        nameLabel.textContent = 'Your name';
        const nameInput = document.createElement('input');
        nameInput.id = 'step-name';
        nameInput.className = 'field-input';
        nameInput.type = 'text';
        nameInput.autocomplete = 'name';
        nameInput.placeholder = 'Alex Morgan';
        nameInput.value = state.name;
        nameInput.addEventListener('input', () => {
          state.name = nameInput.value;
          clearError();
        });
        nameGroup.append(nameLabel, nameInput);

        const emailGroup = document.createElement('div');
        emailGroup.className = 'field-group';
        const emailLabel = document.createElement('label');
        emailLabel.className = 'field-label';
        emailLabel.setAttribute('for', 'step-email');
        emailLabel.textContent = 'Your email';
        const emailInput = document.createElement('input');
        emailInput.id = 'step-email';
        emailInput.className = 'field-input';
        emailInput.type = 'email';
        emailInput.autocomplete = 'email';
        emailInput.placeholder = 'you@domain.com';
        emailInput.value = state.email;
        emailInput.addEventListener('input', () => {
          state.email = emailInput.value;
          clearError();
        });
        emailGroup.append(emailLabel, emailInput);

        row.append(nameGroup, emailGroup);
        screenEl.appendChild(row);
        focusTarget = nameInput;
      }

      if (focusInput && focusTarget) {
        focusTarget.focus({ preventScroll: true });
      }
    }

    function validateStep() {
      if (currentStep === 0 && !state.need.trim()) {
        showError('Select an option or enter what you need to continue.');
        return false;
      }
      if (currentStep === 1 && state.details.trim().length < 5) {
        showError('Please add a brief note about your project.');
        return false;
      }
      if (currentStep === 2 && !state.budget) {
        showError('Choose a budget or scope range to continue.');
        return false;
      }
      if (currentStep === 3 && !state.timeline) {
        showError('Choose a target timeline to continue.');
        return false;
      }
      if (currentStep === 4) {
        if (!state.name.trim()) {
          showError('Please enter your name.');
          return false;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(state.email.trim())) {
          showError('Please enter a valid email address.');
          return false;
        }
      }
      return true;
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        if (currentStep > 0) {
          currentStep -= 1;
          renderStep(true);
        }
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        if (!validateStep()) return;
        if (currentStep < steps.length - 1) {
          currentStep += 1;
          renderStep(true);
        }
      });
    }

    formEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA' && e.target.type !== 'button') {
        e.preventDefault();
        if (currentStep < steps.length - 1 && nextBtn) nextBtn.click();
        else if (submitBtn) submitBtn.click();
      }
    });

    formEl.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!validateStep()) return;

      const subject = `Project inquiry: ${state.need} — ${state.name.trim()}`;
      const bodyLines = [
        `${steps[0]}: ${state.need}`,
        `${steps[1]}: ${state.details.trim()}`,
        `${steps[2]}: ${state.budget}`,
        `${steps[3]}: ${state.timeline}`,
        `Name: ${state.name.trim()}`,
        `Email: ${state.email.trim()}`,
      ];
      const bodyText = bodyLines.join('\n');
      const recipient = isPlaceholderValue(emailValue) ? '' : emailValue.trim();
      const mailtoHref = `mailto:${recipient}?subject=${encodeURIComponent(
        subject
      )}&body=${encodeURIComponent(bodyText)}`;

      if (summaryEl) summaryEl.textContent = bodyText;
      if (fallbackLink) fallbackLink.href = mailtoHref;
      formEl.hidden = true;
      if (doneEl) doneEl.hidden = false;

      window.location.href = mailtoHref;
    });

    if (copyBriefBtn && summaryEl) {
      copyBriefBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(summaryEl.textContent);
          copyBriefBtn.textContent = 'Copied';
          setTimeout(() => {
            copyBriefBtn.textContent = 'Copy brief';
          }, 1800);
        } catch {
          copyBriefBtn.textContent = 'Copy failed';
        }
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        state.need = '';
        state.details = '';
        state.budget = '';
        state.timeline = '';
        state.name = '';
        state.email = '';
        currentStep = 0;
        if (doneEl) doneEl.hidden = true;
        formEl.hidden = false;
        renderStep(true);
      });
    }

    renderStep(false);
  }

  function initContactPage(data) {
    const contact = data.contact || {};
    const emailValue = contact.email || '';

    setText('#contact-page-subtitle', contact.subtitle);
    setText('#contact-heading', contact.heading || "Have an idea? Let's build it.");
    setText('#contact-reply-time', contact.replyTime || '');

    const methodsEl = $('#contact-methods');
    if (methodsEl) {
      methodsEl.innerHTML = '';

      if (!isPlaceholderValue(emailValue)) {
        methodsEl.appendChild(
          createContactMethodCard({
            iconKind: 'email',
            label: 'Email',
            value: emailValue,
            href: `mailto:${emailValue}`,
            copyValue: emailValue,
          })
        );
      }

      if (isSafeHref(contact.linkedin)) {
        methodsEl.appendChild(
          createContactMethodCard({
            iconKind: 'linkedin',
            label: 'LinkedIn',
            value: contact.linkedinLabel || 'LinkedIn Profile',
            href: contact.linkedin,
            external: true,
          })
        );
      }

      if (isSafeHref(contact.github)) {
        methodsEl.appendChild(
          createContactMethodCard({
            iconKind: 'github',
            label: 'GitHub',
            value: contact.githubLabel || 'GitHub Profile',
            href: contact.github,
            external: true,
          })
        );
      }

      if (contact.phone) {
        methodsEl.appendChild(
          createContactMethodCard({
            iconKind: 'phone',
            label: 'Phone',
            value: contact.phone,
            href: `tel:${contact.phone.replace(/\s+/g, '')}`,
          })
        );
      }
    }

    // Resume Links
    ['#contact-resume-download', '#contact-hero-resume-download'].forEach((sel) => {
      const btn = $(sel);
      if (btn && contact.resumeDownload) {
        btn.href = contact.resumeDownload;
        if (contact.resumeFileName) btn.setAttribute('download', contact.resumeFileName);
      }
    });
    const resumeViewBtn = $('#contact-resume-view');
    if (resumeViewBtn && contact.resumeView) {
      resumeViewBtn.href = contact.resumeView;
    }

    // Social Media Icon Buttons
    const socialRow = $('#contact-social-row');
    if (socialRow) {
      socialRow.innerHTML = '';
      const socials = [];
      if (!isPlaceholderValue(emailValue)) {
        socials.push({
          kind: 'email',
          label: `Email ${emailValue}`,
          href: `mailto:${emailValue}`,
          external: false,
        });
      }
      if (isSafeHref(contact.linkedin)) {
        socials.push({
          kind: 'linkedin',
          label: 'LinkedIn Profile',
          href: contact.linkedin,
          external: true,
        });
      }
      if (isSafeHref(contact.github)) {
        socials.push({
          kind: 'github',
          label: 'GitHub Profile',
          href: contact.github,
          external: true,
        });
      }
      if (contact.phone) {
        socials.push({
          kind: 'phone',
          label: `Call ${contact.phone}`,
          href: `tel:${contact.phone.replace(/\s+/g, '')}`,
          external: false,
        });
      }

      socials.forEach((soc) => {
        const a = document.createElement('a');
        a.className = 'social-btn';
        a.href = soc.href;
        a.setAttribute('aria-label', soc.label);
        a.setAttribute('title', soc.label);
        if (soc.external) {
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
        }
        a.appendChild(createSvgIcon(soc.kind));
        socialRow.appendChild(a);
      });
    }

    initContactTabs();
    initQuickContactForm(emailValue);
    initWizardContactForm(contact, data.services, emailValue);
  }

  /* ------------------------------------------------------------------------
     11. Footer & Privacy Modal
     ------------------------------------------------------------------------ */
  function ensurePrivacyDialog() {
    let dialog = $('#privacy-dialog');
    if (dialog) return dialog;

    dialog = document.createElement('dialog');
    dialog.id = 'privacy-dialog';
    dialog.className = 'modal';
    dialog.setAttribute('aria-labelledby', 'privacy-title');
    dialog.innerHTML = `
      <div class="modal__box">
        <div class="modal__head">
          <h2 id="privacy-title" class="modal__title">Privacy</h2>
          <button id="privacy-close" class="icon-btn" type="button" aria-label="Close privacy notice">
            ✕
          </button>
        </div>
        <div class="modal__body">
          <p>
            This portfolio runs entirely in your browser without analytics trackers, third-party
            advertising scripts, or server-side form storage.
          </p>
          <p>
            Contact details entered into the forms stay in local browser memory and are only
            assembled into a standard <code>mailto:</code> draft when you choose to send.
          </p>
        </div>
      </div>
    `;
    document.body.appendChild(dialog);
    return dialog;
  }

  function initFooter(data, currentPage) {
    const footer = data.footer || {};
    const linksEl = $('#footer-links');
    const backToTopBtn = $('#back-to-top');
    const statusText = $('#footer-status-text');
    const copyrightEl = $('#footer-copyright');
    const privacyDialog = ensurePrivacyDialog();
    const privacyClose = $('#privacy-close', privacyDialog);

    if (linksEl) {
      linksEl.innerHTML = '';
      (footer.links || []).forEach((item) => {
        const li = document.createElement('li');
        const isPrivacy =
          (typeof item === 'string' && item.trim().toLowerCase() === 'privacy') ||
          (item && item.action === 'privacy');

        if (isPrivacy) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'footer__link';
          btn.textContent = (item && item.label) || 'Privacy';
          btn.addEventListener('click', () => {
            if (typeof privacyDialog.showModal === 'function') {
              privacyDialog.showModal();
            } else {
              privacyDialog.setAttribute('open', '');
            }
          });
          li.appendChild(btn);
        } else {
          const a = document.createElement('a');
          a.className = 'footer__link';
          a.href = (item && item.href) || './index.html';
          a.textContent = (item && item.label) || (typeof item === 'string' ? item : '');
          if (item && item.page && item.page === currentPage) {
            a.setAttribute('aria-current', 'page');
          }
          li.appendChild(a);
        }

        linksEl.appendChild(li);
      });
    }

    if (privacyClose && privacyDialog) {
      privacyClose.addEventListener('click', () => {
        if (typeof privacyDialog.close === 'function') privacyDialog.close();
        else privacyDialog.removeAttribute('open');
      });

      privacyDialog.addEventListener('click', (e) => {
        if (e.target === privacyDialog && typeof privacyDialog.close === 'function') {
          privacyDialog.close();
        }
      });
    }

    if (backToTopBtn && footer.backToTop) {
      backToTopBtn.hidden = false;
      backToTopBtn.addEventListener('click', () => {
        window.scrollTo({
          top: 0,
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        });
      });
    }

    if (statusText) {
      statusText.textContent =
        (data.hero && data.hero.availability) ||
        (data.contact && data.contact.replyTime) ||
        '';
    }
    if (copyrightEl) {
      copyrightEl.textContent = footer.copyright || '';
    }
  }

  /* ------------------------------------------------------------------------
     12. Scroll Reveal Animations
     ------------------------------------------------------------------------ */
  function initScrollReveals() {
    const revealEls = $$('.reveal');
    if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
      revealEls.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          obs.unobserve(entry.target);
        });
      },
      { threshold: 0.01, rootMargin: '0px 0px 40px 0px' }
    );

    revealEls.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 1.02) {
        el.classList.add('is-visible');
      } else {
        observer.observe(el);
      }
    });
  }

  /* ------------------------------------------------------------------------
     13. Resume PDF Direct Download Enhancer
     ------------------------------------------------------------------------ */
  function buildResumeDownloadUrl(rawPath) {
    const cleanPath = rawPath || './assets/Mubin_Imran_Jahagirdar_Resume.pdf';
    if (!/^https?:$/i.test(window.location.protocol)) {
      return cleanPath;
    }
    try {
      const parsed = new URL(cleanPath, window.location.href);
      parsed.searchParams.set('download', '1');
      return parsed.href;
    } catch {
      return cleanPath.includes('?') ? `${cleanPath}&download=1` : `${cleanPath}?download=1`;
    }
  }

  function initResumeDownloadLinks(data) {
    const contact = (data && data.contact) || {};
    const resumePath = contact.resumeDownload || './assets/Mubin_Imran_Jahagirdar_Resume.pdf';
    const resumeName = contact.resumeFileName || 'Mubin_Imran_Jahagirdar_Resume.pdf';
    const downloadUrl = buildResumeDownloadUrl(resumePath);

    const seen = new Set();
    const targets = [
      '#mobile-resume-download',
      '#home-resume-download',
      '#about-resume-download',
      '#skills-resume-download',
      '#certs-resume-download',
      '#contact-hero-resume-download',
      '#contact-resume-download',
      'a[data-resume-download]',
      'a[href*=".pdf"]',
    ];

    targets.forEach((selector) => {
      $$(selector).forEach((link) => {
        if (!link || seen.has(link)) return;
        seen.add(link);

        link.href = downloadUrl;
        link.setAttribute('download', resumeName);
        if (!link.getAttribute('type')) {
          link.setAttribute('type', 'application/pdf');
        }

        const existingText = (link.textContent || '').replace(/[↓⬇]/g, '').trim();
        const label = /pdf/i.test(existingText) ? 'Download Resume (PDF)' : existingText || 'Download Resume';
        link.textContent = '';
        link.append(createSvgIcon('download'), document.createTextNode(label));
      });
    });
  }

  /* ------------------------------------------------------------------------
     Bootstrap
     ------------------------------------------------------------------------ */
  async function loadPortfolioData() {
    if (/^https?:$/i.test(window.location.protocol)) {
      try {
        const apiRes = await fetch('./api/portfolio', { cache: 'no-store' });
        if (apiRes.ok) {
          return await apiRes.json();
        }
      } catch {
        // Backend API not running (e.g. static host); fall back to portfolio.json
      }
    }

    try {
      const response = await fetch('./portfolio.json', { cache: 'no-store' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return await response.json();
    } catch (fetchErr) {
      if (window.PORTFOLIO_DATA) {
        return window.PORTFOLIO_DATA;
      }
      throw fetchErr;
    }
  }

  async function init() {
    const currentPage = getCurrentPageId();

    try {
      const data = await loadPortfolioData();

      applyTheme(data.theme);
      applyMeta(data.meta, currentPage);
      applyBackground(data.hero);

      initHeader(data, currentPage);
      initPageTransitions();

      if (currentPage === 'home') initHomePage(data);
      else if (currentPage === 'about') initAboutPage(data);
      else if (currentPage === 'education') initEducationPage(data);
      else if (currentPage === 'skills') initSkillsPage(data);
      else if (currentPage === 'projects') initProjectsPage(data);
      else if (currentPage === 'certificates') initCertificatesPage(data);
      else if (currentPage === 'achievements') initAchievementsPage(data);
      else if (currentPage === 'experience') initExperiencePage(data);
      else if (currentPage === 'contact') initContactPage(data);

      initFooter(data, currentPage);
      initResumeDownloadLinks(data);

      runLoader(data.loader, currentPage, () => {
        initScrollReveals();
      });
    } catch (err) {
      console.error('Failed to load portfolio data:', err);
      const loader = $('#loader');
      if (loader) {
        loader.classList.add('is-done');
        loader.setAttribute('aria-hidden', 'true');
      }
      document.body.classList.remove('is-loading');
      $$('main > section, #site-header, #site-footer').forEach((el) => {
        el.hidden = true;
      });
      const errorBox = $('#load-error');
      if (errorBox) errorBox.hidden = false;
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
