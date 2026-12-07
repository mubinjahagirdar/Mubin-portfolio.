/* ==========================================================================
   Portfolio Application — Driven strictly by portfolio.json
   ========================================================================== */

(() => {
  'use strict';

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const prefersReducedMotion = () => reducedMotionQuery.matches;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  /* ------------------------------------------------------------------------
     Helpers
     ------------------------------------------------------------------------ */
  function slugifySection(label) {
    const normalized = String(label || '').trim().toLowerCase();
    if (normalized === 'home') return 'home';
    if (normalized === 'profile' || normalized === 'resume') return 'profile';
    if (normalized === 'services' || normalized === 'projects') return 'services';
    if (normalized === 'my journey' || normalized === 'journey') return 'journey';
    if (normalized === 'contact') return 'contact';
    return normalized.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  function isPlaceholderValue(value) {
    if (typeof value !== 'string') return true;
    const trimmed = value.trim();
    return trimmed === '' || (/^\[.*\]$/.test(trimmed));
  }

  function isSafeHref(url) {
    if (typeof url !== 'string') return false;
    const trimmed = url.trim();
    if (!trimmed || isPlaceholderValue(trimmed)) return false;
    return /^(https?:\/\/|mailto:|#|\.?\/)/i.test(trimmed);
  }

  function getContrastInk(hexColor) {
    const clean = String(hexColor || '').replace('#', '');
    if (!/^[0-9a-f]{6}$/i.test(clean)) return '#121316';
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return luminance > 0.52 ? '#121316' : '#F2F0EA';
  }

  function setMetaContent(selector, value) {
    const el = $(selector);
    if (el && value) el.setAttribute('content', value);
  }

  /* ------------------------------------------------------------------------
     Theme & Meta
     ------------------------------------------------------------------------ */
  function applyTheme(theme) {
    if (!theme) return;
    const root = document.documentElement;
    const colors = theme.colors || {};
    const fonts = theme.fonts || {};

    if (colors.background) {
      root.style.setProperty('--bg', colors.background);
      setMetaContent('meta[name="theme-color"]', colors.background);
    }
    if (colors.surface) root.style.setProperty('--surface', colors.surface);
    if (colors.text) root.style.setProperty('--text', colors.text);
    if (colors.muted) root.style.setProperty('--muted', colors.muted);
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

    // Dynamically request fonts defined in portfolio.json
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

  function applyMeta(meta) {
    if (!meta) return;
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

  /* ------------------------------------------------------------------------
     1. Loading Screen (0-100% counter)
     ------------------------------------------------------------------------ */
  function runLoader(loaderConfig, onComplete) {
    const loader = $('#loader');
    const textEl = $('#loader-text');
    const percentEl = $('#loader-percent');
    const barEl = $('#loader-bar');

    if (!loader) {
      onComplete();
      return;
    }

    document.body.classList.add('is-loading');
    textEl.textContent = (loaderConfig && loaderConfig.text) || '';

    const duration = prefersReducedMotion() ? 120 : 950;
    const start = performance.now();

    function tick(now) {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / duration);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const value = Math.round(eased * 100);

      percentEl.textContent = `${value}%`;
      barEl.style.width = `${value}%`;

      if (progress < 1) {
        requestAnimationFrame(tick);
      } else {
        setTimeout(() => {
          loader.classList.add('is-done');
          loader.setAttribute('aria-hidden', 'true');
          document.body.classList.remove('is-loading');
          onComplete();
        }, prefersReducedMotion() ? 0 : 180);
      }
    }

    requestAnimationFrame(tick);
  }

  /* ------------------------------------------------------------------------
     2. Header (Menu, Live Local Time, CTA)
     ------------------------------------------------------------------------ */
  function initHeader(data) {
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

    // Brand label derived from meta.title
    const rawTitle = (data.meta && data.meta.title) || '';
    const brandName = rawTitle.split('|')[0].trim() || rawTitle;
    brandEl.textContent = brandName;

    // Navigation items
    const navItems = Array.isArray(data.navigation) ? data.navigation : [];
    navList.innerHTML = '';
    mobileNavList.innerHTML = '';

    navItems.forEach((label) => {
      const targetId = slugifySection(label);
      const href = `#${targetId}`;

      const li = document.createElement('li');
      const a = document.createElement('a');
      a.className = 'nav__link';
      a.href = href;
      a.textContent = label;
      a.dataset.navTarget = targetId;
      li.appendChild(a);
      navList.appendChild(li);

      const mLi = document.createElement('li');
      const mA = document.createElement('a');
      mA.className = 'mobile-nav__link';
      mA.href = href;
      mA.innerHTML = `<span></span><span aria-hidden="true">→</span>`;
      mA.firstElementChild.textContent = label;
      mA.addEventListener('click', () => closeDrawer(false));
      mLi.appendChild(mA);
      mobileNavList.appendChild(mLi);
    });

    // CTA
    const ctaText = (data.header && data.header.cta) || '';
    ctaEl.textContent = ctaText;
    mobileCtaEl.textContent = ctaText;
    mobileCtaEl.addEventListener('click', () => closeDrawer(false));

    // Live Local Time
    if (data.header && data.header.showLocalTime) {
      timeWrap.hidden = false;
      mobileTimeWrap.hidden = false;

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
        mobileTimeEl.textContent = formatted;
        mobileTimeEl.setAttribute('datetime', iso);
      };

      updateClock();
      setInterval(updateClock, 1000);
    }

    // Mobile Drawer Toggle
    function openDrawer() {
      drawer.hidden = false;
      menuToggle.setAttribute('aria-expanded', 'true');
      menuToggle.setAttribute('aria-label', 'Close navigation menu');
      document.body.style.overflow = 'hidden';
      const firstLink = $('.mobile-nav__link', drawer);
      if (firstLink) firstLink.focus();
    }

    function closeDrawer(restoreFocus = true) {
      if (drawer.hidden) return;
      drawer.hidden = true;
      menuToggle.setAttribute('aria-expanded', 'false');
      menuToggle.setAttribute('aria-label', 'Open navigation menu');
      document.body.style.overflow = '';
      if (restoreFocus) menuToggle.focus();
    }

    menuToggle.addEventListener('click', () => {
      if (drawer.hidden) openDrawer();
      else closeDrawer(true);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !drawer.hidden) {
        closeDrawer(true);
      }
    });

    // Active section indicator
    const sections = $$('main > section[id]');
    if ('IntersectionObserver' in window && sections.length) {
      const navObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const id = entry.target.id;
            $$('.nav__link', navList).forEach((link) => {
              if (link.dataset.navTarget === id) {
                link.setAttribute('aria-current', 'true');
              } else {
                link.removeAttribute('aria-current');
              }
            });
          });
        },
        { rootMargin: '-40% 0px -50% 0px', threshold: 0 }
      );
      sections.forEach((sec) => navObserver.observe(sec));
    }
  }

  /* ------------------------------------------------------------------------
     3. Hero (Headline with Rotating Roles, Background Photo, Portrait, Buttons)
     ------------------------------------------------------------------------ */
  function initHero(hero) {
    if (!hero) return;
    $('#hero-eyebrow').textContent = hero.eyebrow || '';
    $('#hero-availability-text').textContent = hero.availability || '';

    const summaryEl = $('#hero-summary');
    if (summaryEl) {
      summaryEl.textContent = hero.summary || '';
      summaryEl.hidden = !hero.summary;
    }

    // Background photo (full-page subtle backdrop + dedicated hero backdrop)
    if (!isPlaceholderValue(hero.backgroundPhoto)) {
      const bgUrl = `url("${hero.backgroundPhoto.replace(/"/g, '%22')}")`;
      const siteBg = $('#site-bg');
      const heroBg = $('#hero-bg');
      if (siteBg) siteBg.style.backgroundImage = bgUrl;
      if (heroBg) heroBg.style.backgroundImage = bgUrl;
    }

    // Portrait photo card
    const photoWrap = $('#hero-photo-wrap');
    const photoEl = $('#hero-photo');
    if (photoWrap && photoEl && !isPlaceholderValue(hero.photo)) {
      photoEl.src = hero.photo;
      photoEl.alt = hero.photoAlt || 'Portrait photo';
      photoWrap.hidden = false;
    }

    // Build headline with rotating role span
    const headlineEl = $('#hero-headline');
    headlineEl.innerHTML = '';

    const roles = Array.isArray(hero.rotatingRoles) && hero.rotatingRoles.length
      ? hero.rotatingRoles
      : [''];
    const rawHeadline = hero.headline || '';
    const tokenRegex = /\[rotating role\]/i;
    const match = rawHeadline.match(tokenRegex);

    const roleSpan = document.createElement('span');
    roleSpan.className = 'role-rotator';
    roleSpan.setAttribute('aria-live', 'polite');
    roleSpan.textContent = roles[0];

    if (match) {
      const idx = match.index;
      const before = rawHeadline.slice(0, idx);
      const after = rawHeadline.slice(idx + match[0].length);
      headlineEl.appendChild(document.createTextNode(before));
      headlineEl.appendChild(roleSpan);
      headlineEl.appendChild(document.createTextNode(after));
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

    // Buttons
    const actionsEl = $('#hero-actions');
    actionsEl.innerHTML = '';
    (hero.buttons || []).forEach((btn, index) => {
      const a = document.createElement('a');
      a.className = index === 0 ? 'btn btn--primary' : 'btn btn--ghost';
      a.href = btn.target || '#contact';
      a.textContent = btn.label || '';
      if (btn.external) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }
      actionsEl.appendChild(a);
    });
  }

  /* ------------------------------------------------------------------------
     3.5. Profile (Portrait, Education, Technical Skills, Certifications)
     ------------------------------------------------------------------------ */
  function initProfile(profile) {
    const section = $('#profile');
    if (!section || !profile) return;

    $('#profile-heading').textContent = profile.heading || '';
    $('#profile-subtitle').textContent = profile.subtitle || '';
    $('#profile-summary-title').textContent = profile.summaryTitle || 'Summary';
    $('#profile-summary').textContent = profile.summary || '';
    $('#profile-photo-caption').textContent = profile.photoCaption || '';

    const avatarEl = $('#profile-photo');
    if (avatarEl && !isPlaceholderValue(profile.photo)) {
      avatarEl.src = profile.photo;
      avatarEl.alt = profile.photoAlt || 'Profile photo';
    }

    const highlightsEl = $('#profile-highlights');
    highlightsEl.innerHTML = '';
    (profile.highlights || []).forEach((stat) => {
      const box = document.createElement('div');
      box.className = 'stat-pill';
      const val = document.createElement('strong');
      val.className = 'stat-pill__value';
      val.textContent = stat.value || '';
      const lbl = document.createElement('span');
      lbl.className = 'stat-pill__label';
      lbl.textContent = stat.label || '';
      box.append(val, lbl);
      highlightsEl.appendChild(box);
    });

    if (profile.education) {
      $('#edu-degree').textContent = profile.education.degree || '';
      $('#edu-institution').textContent = profile.education.institution || '';
      $('#edu-details').textContent = profile.education.details || '';
    }

    const skillsGrid = $('#skills-grid');
    skillsGrid.innerHTML = '';
    (profile.skills || []).forEach((group) => {
      const row = document.createElement('div');
      row.className = 'skill-group';

      const cat = document.createElement('span');
      cat.className = 'skill-group__cat';
      cat.textContent = group.category || '';

      const tagsWrap = document.createElement('div');
      tagsWrap.className = 'skill-group__tags';
      (group.items || []).forEach((tagText) => {
        const tag = document.createElement('span');
        tag.className = 'skill-tag';
        tag.textContent = tagText;
        tagsWrap.appendChild(tag);
      });

      row.append(cat, tagsWrap);
      skillsGrid.appendChild(row);
    });

    const certsList = $('#certs-list');
    certsList.innerHTML = '';
    (profile.certifications || []).forEach((cert) => {
      const li = document.createElement('li');
      li.className = 'cert-card';

      const top = document.createElement('div');
      top.className = 'cert-card__top';

      const title = document.createElement('h4');
      title.className = 'cert-card__title';
      title.textContent = cert.title || '';

      const date = document.createElement('span');
      date.className = 'cert-card__date';
      date.textContent = cert.date || '';

      top.append(title, date);
      li.appendChild(top);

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

      certsList.appendChild(li);
    });
  }

  /* ------------------------------------------------------------------------
     4. Services (Horizontal 3D Doors -> Skill Page View)
     ------------------------------------------------------------------------ */
  function initServices(services) {
    if (!services) return;
    $('#services-heading').textContent = services.heading || '';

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

    const items = Array.isArray(services.items) ? services.items : [];
    let activeDoorCard = null;
    let activeDoorButton = null;
    let openTimer = null;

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
      interior.innerHTML = `<span>Entering</span><strong></strong>`;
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
      countSpan.textContent =
        projects.length === 1 ? '1 project' : `${projects.length} projects`;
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

    function createPlaceholderBox(label) {
      const box = document.createElement('div');
      box.className = 'project-card__placeholder';
      box.textContent = label || 'Project preview';
      return box;
    }

    function renderSkillPage(item) {
      const projects = Array.isArray(item.projects) ? item.projects : [];
      skillTitle.textContent = item.title || '';
      skillSummary.textContent = item.summary || '';
      skillCount.textContent =
        projects.length === 1 ? '1 featured project' : `${projects.length} featured projects`;

      skillProjects.innerHTML = '';

      if (projects.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'projects-empty';
        empty.textContent =
          'No published case studies in this room yet — reach out via the contact section to request private work samples.';
        skillProjects.appendChild(empty);
      } else {
        projects.forEach((proj) => {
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
          const nameEl = document.createElement('h4');
          nameEl.className = 'project-card__name';
          nameEl.textContent = proj.name || '';
          nameWrap.appendChild(nameEl);

          if (proj.tech) {
            const techEl = document.createElement('span');
            techEl.className = 'project-card__tech';
            techEl.textContent = proj.tech;
            nameWrap.appendChild(techEl);
          }

          cardHead.appendChild(nameWrap);

          if (isSafeHref(proj.link)) {
            const link = document.createElement('a');
            link.className = 'project-card__link';
            link.href = proj.link;
            if (/^https?:\/\//i.test(proj.link)) {
              link.target = '_blank';
              link.rel = 'noopener noreferrer';
              link.textContent = 'View ↗';
            } else {
              link.textContent = 'Discuss →';
            }
            cardHead.appendChild(link);
          } else if (proj.link) {
            const ref = document.createElement('span');
            ref.className = 'door-leaf__count';
            ref.textContent = proj.link;
            cardHead.appendChild(ref);
          }

          cardBody.appendChild(cardHead);

          if (proj.description) {
            const descEl = document.createElement('p');
            descEl.className = 'project-card__desc';
            descEl.textContent = proj.description;
            cardBody.appendChild(descEl);
          }

          article.append(media, cardBody);
          skillProjects.appendChild(article);
        });
      }

      skillStage.hidden = false;
      skillStage.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'nearest',
      });
      skillBack.focus({ preventScroll: true });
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

    skillBack.addEventListener('click', closeSkillStage);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !skillStage.hidden) {
        closeSkillStage();
      }
    });

    // Horizontal swipe buttons
    const scrollByCard = (dir) => {
      const firstCard = $('.door-card', track);
      const step = firstCard ? firstCard.getBoundingClientRect().width + 20 : 340;
      viewport.scrollBy({
        left: dir * step,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
    };

    prevBtn.addEventListener('click', () => scrollByCard(-1));
    nextBtn.addEventListener('click', () => scrollByCard(1));

    // Pointer drag-to-scroll on desktop without interfering with clicks
    let isPointerDown = false;
    let wasDragging = false;
    let startX = 0;
    let startScrollLeft = 0;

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

  /* ------------------------------------------------------------------------
     5. Journey Timeline (Newest First + Rolling Year Digits)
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
    // Show the primary/latest year in the period
    return matches[matches.length - 1];
  }

  function initJourney(journey) {
    if (!journey) return;
    $('#journey-heading').textContent = journey.heading || '';

    const digitsWrap = $('#year-digits');
    const periodCaption = $('#year-period-caption');
    const listEl = $('#journey-list');

    // Build 4 rolling digit drums (0-9 + fallback '—' at index 10)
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

    // Order items newest first when requested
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

    // Update active milestone & rolling digits on scroll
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

  /* ------------------------------------------------------------------------
     6. Contact — 5-Step Single-Question Wizard (mailto delivery)
     ------------------------------------------------------------------------ */
  function initContact(contact, services) {
    if (!contact) return;

    $('#contact-heading').textContent = contact.heading || '';
    $('#contact-reply-time').textContent = contact.replyTime || '';

    const emailValue = contact.email || '';
    const emailLink = $('#contact-email-link');
    emailLink.textContent = emailValue;
    emailLink.href = isPlaceholderValue(emailValue) ? '#contact' : `mailto:${emailValue}`;

    const extraLinksEl = $('#contact-extra-links');
    if (extraLinksEl) {
      extraLinksEl.innerHTML = '';
      if (contact.phone) {
        const phoneA = document.createElement('a');
        phoneA.className = 'contact__pill-link';
        phoneA.href = `tel:${contact.phone.replace(/\s+/g, '')}`;
        phoneA.textContent = contact.phone;
        extraLinksEl.appendChild(phoneA);
      }
      if (isSafeHref(contact.linkedin)) {
        const liA = document.createElement('a');
        liA.className = 'contact__pill-link';
        liA.href = contact.linkedin;
        liA.target = '_blank';
        liA.rel = 'noopener noreferrer';
        liA.textContent = contact.linkedinLabel || 'LinkedIn ↗';
        extraLinksEl.appendChild(liA);
      }
    }

    const copyEmailBtn = $('#copy-email-btn');
    copyEmailBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(emailValue);
        copyEmailBtn.textContent = 'Copied';
        setTimeout(() => {
          copyEmailBtn.textContent = 'Copy';
        }, 1800);
      } catch {
        copyEmailBtn.textContent = emailValue;
      }
    });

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

    const steps =
      (contact.form && Array.isArray(contact.form.steps) && contact.form.steps.length === 5)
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
      errorEl.textContent = msg;
      errorEl.hidden = false;
    }

    function clearError() {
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
      counterEl.textContent = `Step ${currentStep + 1} of ${total}`;
      progressEl.style.width = `${((currentStep + 1) / total) * 100}%`;

      prevBtn.hidden = currentStep === 0;
      nextBtn.hidden = currentStep === total - 1;
      submitBtn.hidden = currentStep !== total - 1;

      screenEl.innerHTML = '';
      const question = document.createElement('h3');
      question.className = 'wizard__question';
      question.textContent = steps[currentStep];
      screenEl.appendChild(question);

      let focusTarget = null;

      if (currentStep === 0) {
        const chips = createChipSelector(serviceOptions, state.need, (val) => {
          state.need = val;
          customInput.value = '';
        });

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
          'Under $1,000',
          '$1,000 – $3,000',
          '$3,000 – $8,000',
          '$8,000+',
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
        showError('Choose a budget range to continue.');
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
        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailPattern.test(state.email.trim())) {
          showError('Please enter a valid email address.');
          return false;
        }
      }
      return true;
    }

    prevBtn.addEventListener('click', () => {
      if (currentStep > 0) {
        currentStep -= 1;
        renderStep(true);
      }
    });

    nextBtn.addEventListener('click', () => {
      if (!validateStep()) return;
      if (currentStep < steps.length - 1) {
        currentStep += 1;
        renderStep(true);
      }
    });

    formEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA' && e.target.type !== 'button') {
        e.preventDefault();
        if (currentStep < steps.length - 1) {
          nextBtn.click();
        } else {
          submitBtn.click();
        }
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

      summaryEl.textContent = bodyText;
      fallbackLink.href = mailtoHref;
      formEl.hidden = true;
      doneEl.hidden = false;

      window.location.href = mailtoHref;
    });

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

    resetBtn.addEventListener('click', () => {
      state.need = '';
      state.details = '';
      state.budget = '';
      state.timeline = '';
      state.name = '';
      state.email = '';
      currentStep = 0;
      doneEl.hidden = true;
      formEl.hidden = false;
      renderStep(true);
    });

    renderStep(false);
  }

  /* ------------------------------------------------------------------------
     7. Footer & Privacy Modal
     ------------------------------------------------------------------------ */
  function initFooter(data) {
    const footer = data.footer || {};
    const linksEl = $('#footer-links');
    const backToTopBtn = $('#back-to-top');
    const statusText = $('#footer-status-text');
    const copyrightEl = $('#footer-copyright');
    const privacyDialog = $('#privacy-dialog');
    const privacyClose = $('#privacy-close');

    linksEl.innerHTML = '';
    (footer.links || []).forEach((label) => {
      const li = document.createElement('li');
      if (String(label).trim().toLowerCase() === 'privacy') {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'footer__link';
        btn.textContent = label;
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
        a.href = `#${slugifySection(label)}`;
        a.textContent = label;
        li.appendChild(a);
      }
      linksEl.appendChild(li);
    });

    if (privacyClose) {
      privacyClose.addEventListener('click', () => {
        if (typeof privacyDialog.close === 'function') {
          privacyDialog.close();
        } else {
          privacyDialog.removeAttribute('open');
        }
      });

      privacyDialog.addEventListener('click', (e) => {
        if (e.target === privacyDialog && typeof privacyDialog.close === 'function') {
          privacyDialog.close();
        }
      });
    }

    if (footer.backToTop) {
      backToTopBtn.hidden = false;
      backToTopBtn.addEventListener('click', () => {
        window.scrollTo({
          top: 0,
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        });
      });
    }

    statusText.textContent =
      (data.hero && data.hero.availability) ||
      (data.contact && data.contact.replyTime) ||
      '';
    copyrightEl.textContent = footer.copyright || '';
  }

  /* ------------------------------------------------------------------------
     Scroll Reveal Animations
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
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );

    revealEls.forEach((el) => observer.observe(el));
  }

  /* ------------------------------------------------------------------------
     Bootstrap
     ------------------------------------------------------------------------ */
  async function loadPortfolioData() {
    try {
      const response = await fetch('./portfolio.json', { cache: 'no-store' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return await response.json();
    } catch (fetchErr) {
      const fallbackEl = $('#portfolio-fallback');
      if (fallbackEl && fallbackEl.textContent.trim()) {
        return JSON.parse(fallbackEl.textContent);
      }
      throw fetchErr;
    }
  }

  async function init() {
    try {
      const data = await loadPortfolioData();

      applyTheme(data.theme);
      applyMeta(data.meta);

      initHeader(data);
      initHero(data.hero);
      initProfile(data.profile);
      initServices(data.services);
      initJourney(data.journey);
      initContact(data.contact, data.services);
      initFooter(data);

      runLoader(data.loader, () => {
        initScrollReveals();
      });
    } catch (err) {
      console.error('Failed to load portfolio.json:', err);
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
