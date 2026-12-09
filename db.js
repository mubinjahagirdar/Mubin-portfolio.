/* ==========================================================================
   SQLite Database Layer (Built-in node:sqlite DatabaseSync)
   ========================================================================== */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { encryptSecret, decryptSecret } = require('./services/crypto');

function safeJsonParse(str, fallback) {
  if (!str) return fallback;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || `item-${Date.now()}`;
}

function normalizeCertDedupeKey({ title, issuer, date, credentialId }) {
  if (credentialId && String(credentialId).trim()) {
    return `cred:${String(credentialId).trim().toLowerCase()}`;
  }
  const norm = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  return `ti:${norm(title)}|${norm(issuer)}|${norm(date)}`;
}

function createDatabase(rootDir) {
  const dataDir = path.join(rootDir, 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'portfolio.db');
  const db = new DatabaseSync(dbPath);

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      meta_title TEXT NOT NULL,
      meta_description TEXT NOT NULL,
      eyebrow TEXT,
      headline TEXT,
      rotating_roles_json TEXT,
      summary TEXT,
      about_subtitle TEXT,
      photo_url TEXT,
      photo_alt TEXT,
      photo_caption TEXT,
      location TEXT,
      availability TEXT,
      email TEXT,
      phone TEXT,
      linkedin_url TEXT,
      linkedin_label TEXT,
      github_url TEXT,
      github_username TEXT,
      github_label TEXT,
      resume_view_url TEXT,
      resume_download_url TEXT,
      resume_file_name TEXT,
      reply_time TEXT,
      highlights_json TEXT,
      pillars_json TEXT,
      facts_json TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      tech TEXT,
      languages_json TEXT,
      topics_json TEXT,
      description TEXT,
      image_url TEXT,
      repo_url TEXT,
      live_demo_url TEXT,
      github_repo_id INTEGER UNIQUE,
      github_owner TEXT,
      github_repo_name TEXT,
      stars INTEGER NOT NULL DEFAULT 0,
      last_pushed_at TEXT,
      github_etag TEXT,
      source TEXT NOT NULL DEFAULT 'manual',
      github_status TEXT NOT NULL DEFAULT 'local',
      featured INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS certificates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      issuer TEXT NOT NULL,
      issue_date TEXT,
      category TEXT DEFAULT 'General',
      credential_id TEXT,
      credential_url TEXT,
      file_url TEXT,
      file_type TEXT DEFAULT 'none',
      detail TEXT,
      source TEXT NOT NULL DEFAULT 'manual',
      dedupe_key TEXT UNIQUE,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS achievements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      badge TEXT,
      title TEXT NOT NULL,
      meta TEXT,
      description TEXT,
      date TEXT,
      category TEXT DEFAULT 'General',
      link TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS skills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      summary TEXT,
      items_json TEXT NOT NULL,
      applied_in_json TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS education (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      degree TEXT NOT NULL,
      institution TEXT NOT NULL,
      period TEXT,
      year_level TEXT,
      sgpa TEXT,
      cgpa TEXT,
      details TEXT,
      coursework_json TEXT,
      highlights_json TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS experience (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period TEXT NOT NULL,
      role TEXT NOT NULL,
      organisation TEXT NOT NULL,
      points_json TEXT,
      type TEXT DEFAULT 'Milestone',
      is_spotlight INTEGER NOT NULL DEFAULT 0,
      summary TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS oauth_connections (
      provider TEXT PRIMARY KEY,
      connected INTEGER NOT NULL DEFAULT 0,
      account_id TEXT,
      account_username TEXT,
      account_name TEXT,
      scopes TEXT,
      encrypted_access_token TEXT,
      encrypted_refresh_token TEXT,
      expires_at TEXT,
      metadata_json TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sync_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      provider TEXT NOT NULL,
      trigger_type TEXT NOT NULL,
      status TEXT NOT NULL,
      new_items INTEGER NOT NULL DEFAULT 0,
      updated_items INTEGER NOT NULL DEFAULT 0,
      archived_items INTEGER NOT NULL DEFAULT 0,
      message TEXT,
      details_json TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      token_hash TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS oauth_states (
      state TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      expires_at INTEGER NOT NULL
    );
  `);

  function loadSeedJson() {
    const jsonPath = path.join(rootDir, 'portfolio.json');
    if (!fs.existsSync(jsonPath)) return null;
    return JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  }

  function seedIfEmpty() {
    const existing = db.prepare('SELECT id FROM profile WHERE id = 1').get();
    if (existing) return;

    const seed = loadSeedJson();
    if (!seed) return;

    const now = new Date().toISOString();
    const meta = seed.meta || {};
    const hero = seed.hero || {};
    const profile = seed.profile || {};
    const about = profile.about || {};
    const contact = seed.contact || {};
    const githubUrl = contact.github || 'https://github.com/mubinjahagirdar';
    const githubUsername =
      process.env.GITHUB_USERNAME ||
      (githubUrl.replace(/\/+$/, '').split('/').pop() || 'mubinjahagirdar');

    db.prepare(
      `INSERT INTO profile (
        id, meta_title, meta_description, eyebrow, headline, rotating_roles_json,
        summary, about_subtitle, photo_url, photo_alt, photo_caption, location,
        availability, email, phone, linkedin_url, linkedin_label, github_url,
        github_username, github_label, resume_view_url, resume_download_url,
        resume_file_name, reply_time, highlights_json, pillars_json, facts_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      1,
      meta.title || 'Mubin Imran Jahagirdar | Computer Engineering Portfolio',
      meta.description || '',
      hero.eyebrow || '',
      hero.headline || '',
      JSON.stringify(hero.rotatingRoles || []),
      profile.summary || hero.summary || '',
      profile.subtitle || '',
      profile.photo || hero.photo || './assets/images/mubin-portrait.jpg',
      profile.photoAlt || hero.photoAlt || '',
      profile.photoCaption || '',
      about.location || 'Talegaon Dabhade, Maharashtra',
      about.availability || hero.availability || '',
      contact.email || 'jahagirdarmj27@gmail.com',
      contact.phone || '+91 7083861077',
      contact.linkedin || 'https://www.linkedin.com/in/mubin-jahagirdar-705978383',
      contact.linkedinLabel || 'linkedin.com/in/mubin-jahagirdar-705978383',
      githubUrl,
      githubUsername,
      contact.githubLabel || `github.com/${githubUsername}`,
      contact.resumeView || './assets/resume.html',
      contact.resumeDownload || './assets/Mubin_Imran_Jahagirdar_Resume.pdf',
      contact.resumeFileName || 'Mubin_Imran_Jahagirdar_Resume.pdf',
      contact.replyTime || '',
      JSON.stringify(profile.highlights || []),
      JSON.stringify(about.pillars || []),
      JSON.stringify(about.facts || []),
      now
    );

    // Seed Projects from services.items
    const insertProj = db.prepare(
      `INSERT OR IGNORE INTO projects (
        slug, name, category, tech, languages_json, topics_json, description,
        image_url, repo_url, live_demo_url, github_repo_id, github_owner,
        github_repo_name, stars, last_pushed_at, source, github_status,
        featured, sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    let projIdx = 0;
    const servicesItems = (seed.services && seed.services.items) || [];
    servicesItems.forEach((group) => {
      (group.projects || []).forEach((proj) => {
        const techParts = String(proj.tech || '')
          .split('·')
          .map((s) => s.trim())
          .filter(Boolean);
        const langs = techParts.filter((t) =>
          ['C', 'C++', 'HTML', 'CSS', 'JavaScript', 'TypeScript', 'Python'].includes(t)
        );
        const repoUrl =
          proj.repoUrl ||
          (proj.link && /github\.com/i.test(proj.link) ? proj.link : null);
        const liveDemoUrl =
          proj.liveDemoUrl ||
          (proj.link && !/github\.com/i.test(proj.link) ? proj.link : null);

        insertProj.run(
          slugify(proj.name),
          proj.name,
          group.title || 'General',
          proj.tech || '',
          JSON.stringify(langs),
          JSON.stringify(techParts),
          proj.description || '',
          proj.image || null,
          repoUrl,
          liveDemoUrl,
          null,
          null,
          null,
          0,
          now,
          'manual',
          'local',
          1,
          projIdx++,
          now,
          now
        );
      });
    });

    // Seed Certificates
    const insertCert = db.prepare(
      `INSERT OR IGNORE INTO certificates (
        title, issuer, issue_date, category, credential_id, credential_url,
        file_url, file_type, detail, source, dedupe_key, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    (profile.certifications || []).forEach((cert) => {
      const key = normalizeCertDedupeKey({
        title: cert.title,
        issuer: cert.issuer,
        date: cert.date,
        credentialId: cert.credentialId,
      });
      insertCert.run(
        cert.title,
        cert.issuer || '',
        cert.date || '',
        cert.category || 'General',
        cert.credentialId || null,
        cert.credentialUrl || null,
        cert.fileUrl || null,
        cert.fileType || 'none',
        cert.detail || '',
        'manual',
        key,
        now,
        now
      );
    });

    // Seed Achievements
    const insertAch = db.prepare(
      `INSERT INTO achievements (
        badge, title, meta, description, date, category, link, sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    (profile.achievements || []).forEach((ach, idx) => {
      insertAch.run(
        ach.badge || 'Achievement',
        ach.title,
        ach.meta || '',
        ach.description || '',
        ach.date || '',
        ach.badge || 'Academic',
        ach.link || null,
        idx,
        now,
        now
      );
    });

    // Seed Skills
    const insertSkill = db.prepare(
      `INSERT INTO skills (category, summary, items_json, applied_in_json, sort_order)
       VALUES (?, ?, ?, ?, ?)`
    );
    (profile.skills || []).forEach((sk, idx) => {
      insertSkill.run(
        sk.category,
        sk.summary || '',
        JSON.stringify(sk.items || []),
        JSON.stringify(sk.appliedIn || []),
        idx
      );
    });

    // Seed Education
    if (profile.education) {
      const edu = profile.education;
      db.prepare(
        `INSERT INTO education (
          degree, institution, period, year_level, sgpa, cgpa, details,
          coursework_json, highlights_json, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        edu.degree || '',
        edu.institution || '',
        edu.period || '',
        edu.yearLevel || '',
        edu.sgpa || '',
        edu.cgpa || '',
        edu.details || '',
        JSON.stringify(edu.coursework || []),
        JSON.stringify(edu.academicHighlights || []),
        0
      );
    }

    // Seed Experience (spotlights + timeline items)
    const insertExp = db.prepare(
      `INSERT INTO experience (
        period, role, organisation, points_json, type, is_spotlight, summary, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const journey = seed.journey || {};
    (journey.spotlights || []).forEach((sp, idx) => {
      insertExp.run(
        sp.period || '',
        sp.title || '',
        sp.organisation || '',
        JSON.stringify([]),
        sp.type || 'Program',
        1,
        sp.summary || '',
        idx
      );
    });
    (journey.items || []).forEach((it, idx) => {
      insertExp.run(
        it.period || '',
        it.role || '',
        it.organisation || '',
        JSON.stringify(it.points || []),
        'Timeline',
        0,
        '',
        idx
      );
    });
  }

  seedIfEmpty();

  /* ----------------------------------------------------------------------
     Query & Portfolio Payload Builders
     ---------------------------------------------------------------------- */
  function getProfileRow() {
    return db.prepare('SELECT * FROM profile WHERE id = 1').get();
  }

  function listProjects(includeArchived = true) {
    const sql = includeArchived
      ? 'SELECT * FROM projects ORDER BY sort_order ASC, last_pushed_at DESC, id DESC'
      : "SELECT * FROM projects WHERE github_status != 'deleted_upstream' ORDER BY sort_order ASC, last_pushed_at DESC, id DESC";
    return db
      .prepare(sql)
      .all()
      .map((row) => ({
        id: row.id,
        slug: row.slug,
        name: row.name,
        category: row.category,
        tech: row.tech || '',
        languages: safeJsonParse(row.languages_json, []),
        topics: safeJsonParse(row.topics_json, []),
        description: row.description || '',
        image: row.image_url || '',
        repoUrl: row.repo_url || '',
        liveDemoUrl: row.live_demo_url || '',
        link: row.live_demo_url || row.repo_url || './contact.html',
        githubRepoId: row.github_repo_id || null,
        githubOwner: row.github_owner || null,
        githubRepoName: row.github_repo_name || null,
        stars: row.stars || 0,
        lastUpdated: row.last_pushed_at || row.updated_at,
        githubEtag: row.github_etag || null,
        source: row.source,
        githubStatus: row.github_status,
        featured: Boolean(row.featured),
        sortOrder: row.sort_order,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
  }

  function listCertificates() {
    return db
      .prepare('SELECT * FROM certificates ORDER BY id ASC')
      .all()
      .map((row) => ({
        id: row.id,
        title: row.title,
        issuer: row.issuer,
        date: row.issue_date || '',
        category: row.category || 'General',
        credentialId: row.credential_id || '',
        credentialUrl: row.credential_url || '',
        fileUrl: row.file_url || '',
        fileType: row.file_type || 'none',
        detail: row.detail || '',
        source: row.source || 'manual',
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
  }

  function listAchievements() {
    return db
      .prepare('SELECT * FROM achievements ORDER BY sort_order ASC, id DESC')
      .all()
      .map((row) => ({
        id: row.id,
        badge: row.badge || 'Achievement',
        title: row.title,
        meta: row.meta || '',
        description: row.description || '',
        date: row.date || '',
        category: row.category || 'Academic',
        link: row.link || '',
      }));
  }

  function listSkills() {
    return db
      .prepare('SELECT * FROM skills ORDER BY sort_order ASC, id ASC')
      .all()
      .map((row) => ({
        id: row.id,
        category: row.category,
        summary: row.summary || '',
        items: safeJsonParse(row.items_json, []),
        appliedIn: safeJsonParse(row.applied_in_json, []),
      }));
  }

  function getEducation() {
    const rows = db.prepare('SELECT * FROM education ORDER BY sort_order ASC, id ASC').all();
    const primary = rows[0];
    if (!primary) return null;
    return {
      id: primary.id,
      degree: primary.degree,
      institution: primary.institution,
      period: primary.period || '',
      yearLevel: primary.year_level || '',
      sgpa: primary.sgpa || '',
      cgpa: primary.cgpa || '',
      details: primary.details || '',
      coursework: safeJsonParse(primary.coursework_json, []),
      academicHighlights: safeJsonParse(primary.highlights_json, []),
      entries: rows.map((r) => ({
        id: r.id,
        degree: r.degree,
        institution: r.institution,
        period: r.period || '',
        yearLevel: r.year_level || '',
        sgpa: r.sgpa || '',
        cgpa: r.cgpa || '',
        details: r.details || '',
        coursework: safeJsonParse(r.coursework_json, []),
        academicHighlights: safeJsonParse(r.highlights_json, []),
      })),
    };
  }

  function listExperience() {
    const rows = db.prepare('SELECT * FROM experience ORDER BY sort_order ASC, id ASC').all();
    const spotlights = rows
      .filter((r) => r.is_spotlight === 1)
      .map((r) => ({
        id: r.id,
        type: r.type || 'Program',
        period: r.period,
        title: r.role,
        organisation: r.organisation,
        summary: r.summary || '',
      }));
    const items = rows
      .filter((r) => r.is_spotlight === 0)
      .map((r) => ({
        id: r.id,
        period: r.period,
        role: r.role,
        organisation: r.organisation,
        points: safeJsonParse(r.points_json, []),
      }));
    return { spotlights, items };
  }

  function getPublicConnectionSummary() {
    const rows = db
      .prepare(
        'SELECT provider, connected, account_username, account_name, scopes, metadata_json, updated_at FROM oauth_connections'
      )
      .all();
    const out = {};
    rows.forEach((r) => {
      out[r.provider] = {
        connected: Boolean(r.connected),
        username: r.account_username || null,
        name: r.account_name || null,
        scopes: r.scopes || '',
        metadata: safeJsonParse(r.metadata_json, {}),
        updatedAt: r.updated_at,
      };
    });
    return out;
  }

  function buildPortfolioPayload() {
    const seed = loadSeedJson() || {};
    const p = getProfileRow();
    const projects = listProjects(true);
    const certs = listCertificates();
    const achievements = listAchievements();
    const skills = listSkills();
    const education = getEducation();
    const exp = listExperience();

    // Group projects cleanly by category for wooden 3D doors & catalog
    const categoryOrder = ['C / C++ & Systems', 'Web & Marketplace UI', 'AI, BFSI & Cybersecurity'];
    const summaryMap = {
      'C / C++ & Systems':
        'Structured C data layers, binary-file persistence, C++/STL interfaces, OOP, and data structures.',
      'Web & Marketplace UI':
        'Web platforms, AI-assisted product prototyping, UI/UX simplification, and dual-sided marketplace concepts.',
      'AI, BFSI & Cybersecurity':
        'Generative AI fundamentals, AI in Financial Services, Risk & Fraud Detection, and practical ethical hacking.',
    };
    const grouped = new Map();
    categoryOrder.forEach((cat) => grouped.set(cat, []));
    projects.forEach((proj) => {
      const cat = proj.category || 'GitHub Repositories';
      if (!grouped.has(cat)) grouped.set(cat, []);
      grouped.get(cat).push(proj);
    });

    const serviceItems = [];
    grouped.forEach((catProjects, title) => {
      if (catProjects.length === 0) return;
      serviceItems.push({
        title,
        summary:
          summaryMap[title] ||
          `${catProjects.length} repository ${catProjects.length === 1 ? 'project' : 'projects'} synced into this track.`,
        projects: catProjects,
      });
    });

    // Compute fresh dynamic highlight counts while preserving academic numbers
    const rawHighlights = p ? safeJsonParse(p.highlights_json, []) : [];
    const highlights = rawHighlights.map((h) => {
      if (/projects/i.test(h.label)) {
        return { label: h.label, value: `${projects.length}` };
      }
      if (/certifications/i.test(h.label)) {
        return { label: h.label, value: `${certs.length}` };
      }
      return h;
    });

    const navigation = [
      { label: 'Home', href: './index.html', page: 'home' },
      { label: 'About', href: './about.html', page: 'about' },
      { label: 'Education', href: './education.html', page: 'education' },
      { label: 'Skills', href: './skills.html', page: 'skills' },
      { label: 'Projects', href: './projects.html', page: 'projects' },
      {
        label: 'More',
        dropdown: [
          {
            label: 'Certificates',
            href: './certificates.html',
            page: 'certificates',
            desc: `${certs.length} verified credentials & PDFs`,
          },
          {
            label: 'Achievements',
            href: './achievements.html',
            page: 'achievements',
            desc: `${achievements.length} academic & technical honors`,
          },
          {
            label: 'Experience',
            href: './experience.html',
            page: 'experience',
            desc: 'Internships, simulations & timeline',
          },
          {
            label: 'Contact',
            href: './contact.html',
            page: 'contact',
            desc: 'Email, LinkedIn, GitHub & resume',
          },
          {
            label: 'Admin Dashboard',
            href: './admin.html',
            page: 'admin',
            desc: 'Sync GitHub, LinkedIn & manage content',
          },
        ],
      },
    ];

    const footerLinks = [
      { label: 'Home', href: './index.html', page: 'home' },
      { label: 'About', href: './about.html', page: 'about' },
      { label: 'Education', href: './education.html', page: 'education' },
      { label: 'Skills', href: './skills.html', page: 'skills' },
      { label: 'Projects', href: './projects.html', page: 'projects' },
      { label: 'Certificates', href: './certificates.html', page: 'certificates' },
      { label: 'Achievements', href: './achievements.html', page: 'achievements' },
      { label: 'Experience', href: './experience.html', page: 'experience' },
      { label: 'Contact', href: './contact.html', page: 'contact' },
      { label: 'Admin', href: './admin.html', page: 'admin' },
      { label: 'Privacy', action: 'privacy' },
    ];

    return {
      meta: {
        title: p ? p.meta_title : 'Mubin Imran Jahagirdar | Computer Engineering Portfolio',
        description: p ? p.meta_description : '',
      },
      theme: seed.theme || {
        mode: 'luxury-purple',
        colors: {
          background: '#582594',
          surface: '#FFFFFF',
          text: '#1C102E',
          muted: '#52416B',
          accent: '#C8F25C',
        },
        fonts: { heading: 'Space Grotesk', body: 'Inter' },
      },
      navigation,
      loader: seed.loader || {
        type: 'percentage_counter',
        text: "Loading Mubin Imran Jahagirdar's portfolio",
      },
      header: {
        showLocalTime: true,
        cta: 'Start a project',
        ctaHref: './contact.html',
      },
      hero: {
        eyebrow: p ? p.eyebrow : '',
        headline: p ? p.headline : '',
        rotatingRoles: p ? safeJsonParse(p.rotating_roles_json, []) : [],
        summary: p ? p.summary : '',
        photo: p ? p.photo_url : './assets/images/mubin-portrait.jpg',
        photoAlt: p ? p.photo_alt : '',
        backgroundPhoto: p ? p.photo_url : './assets/images/mubin-portrait.jpg',
        buttons: [
          { label: 'Work with me', target: './contact.html' },
          { label: 'View projects', target: './projects.html' },
          {
            label: 'Download Resume',
            target: p ? p.resume_download_url : './assets/Mubin_Imran_Jahagirdar_Resume.pdf',
            download: p ? p.resume_file_name : 'Mubin_Imran_Jahagirdar_Resume.pdf',
          },
          { label: 'View Resume ↗', target: p ? p.resume_view_url : './assets/resume.html', external: true },
        ],
        availability: p ? p.availability : '',
      },
      homeExplore: [
        {
          index: '01',
          title: 'About Me',
          summary: 'Background, engineering mindset, academic highlights, and focus areas.',
          href: './about.html',
          cta: 'Read profile →',
        },
        {
          index: '02',
          title: 'Education',
          summary: education
            ? `${education.degree} (${education.yearLevel}), SGPA ${education.sgpa}, CGPA ${education.cgpa}.`
            : 'Academic record & core coursework.',
          href: './education.html',
          cta: 'View academics →',
        },
        {
          index: '03',
          title: 'Technical Skills',
          summary: 'C, C++, STL, OOP, Data Structures, Web Development, REST APIs, AI & Cybersecurity.',
          href: './skills.html',
          cta: 'Explore stack →',
        },
        {
          index: '04',
          title: 'Projects',
          summary: `${projects.length} builds & GitHub-synced repositories behind wooden 3D doors.`,
          href: './projects.html',
          cta: 'Open projects →',
        },
        {
          index: '05',
          title: 'Certifications',
          summary: `${certs.length} verified credentials with PDF/image viewing and verification URLs.`,
          href: './certificates.html',
          cta: 'View credentials →',
        },
        {
          index: '06',
          title: 'Achievements & Experience',
          summary: `${achievements.length} distinctions plus virtual internships & timeline.`,
          href: './achievements.html',
          cta: 'View honors →',
        },
      ],
      profile: {
        heading: 'About Mubin Imran Jahagirdar',
        subtitle: p ? p.about_subtitle : '',
        summaryTitle: 'Professional Summary',
        summary: p ? p.summary : '',
        photo: p ? p.photo_url : './assets/images/mubin-portrait.jpg',
        photoAlt: p ? p.photo_alt : '',
        photoCaption: p ? p.photo_caption : '',
        highlights,
        about: {
          location: p ? p.location : '',
          availability: p ? p.availability : '',
          pillars: p ? safeJsonParse(p.pillars_json, []) : [],
          facts: p ? safeJsonParse(p.facts_json, []) : [],
        },
        education,
        skills,
        certifications: certs,
        achievements,
      },
      services: {
        heading: 'Pick a door',
        layout: 'horizontal_swipe_doors',
        interaction: 'wooden door opens in 3D on click, then shows that skill page',
        items: serviceItems,
      },
      journey: {
        heading: 'How I got here',
        layout: 'scroll_timeline_with_animated_year',
        order: 'newest_first',
        spotlights: exp.spotlights,
        items: exp.items,
      },
      contact: {
        heading: "Have an idea? Let's build it.",
        subtitle: p ? p.availability : '',
        email: p ? p.email : '',
        phone: p ? p.phone : '',
        linkedin: p ? p.linkedin_url : '',
        linkedinLabel: p ? p.linkedin_label : '',
        github: p ? p.github_url : '',
        githubUsername: p ? p.github_username : 'mubinjahagirdar',
        githubLabel: p ? p.github_label : '',
        resumeView: p ? p.resume_view_url : './assets/resume.html',
        resumeDownload: p ? p.resume_download_url : './assets/Mubin_Imran_Jahagirdar_Resume.pdf',
        resumeFileName: p ? p.resume_file_name : 'Mubin_Imran_Jahagirdar_Resume.pdf',
        form: (seed.contact && seed.contact.form) || {
          type: 'multi_step',
          delivery: 'mailto',
          steps: [
            'What do you need?',
            'Project details',
            'Budget',
            'Timeline',
            'Your name and email',
          ],
        },
        replyTime: p ? p.reply_time : '',
      },
      footer: {
        links: footerLinks,
        backToTop: true,
        copyright: '© 2026 Mubin Imran Jahagirdar',
      },
      integrations: getPublicConnectionSummary(),
    };
  }

  /* ----------------------------------------------------------------------
     CRUD & Sync Persistence Helpers
     ---------------------------------------------------------------------- */
  function updateProfile(fields) {
    const p = getProfileRow();
    if (!p) return null;
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE profile SET
        meta_title = ?, meta_description = ?, eyebrow = ?, headline = ?,
        rotating_roles_json = ?, summary = ?, about_subtitle = ?, location = ?,
        availability = ?, email = ?, phone = ?, linkedin_url = ?, linkedin_label = ?,
        github_url = ?, github_username = ?, github_label = ?, reply_time = ?,
        highlights_json = ?, pillars_json = ?, facts_json = ?, updated_at = ?
      WHERE id = 1`
    ).run(
      fields.metaTitle !== undefined ? fields.metaTitle : p.meta_title,
      fields.metaDescription !== undefined ? fields.metaDescription : p.meta_description,
      fields.eyebrow !== undefined ? fields.eyebrow : p.eyebrow,
      fields.headline !== undefined ? fields.headline : p.headline,
      fields.rotatingRoles !== undefined
        ? JSON.stringify(fields.rotatingRoles)
        : p.rotating_roles_json,
      fields.summary !== undefined ? fields.summary : p.summary,
      fields.aboutSubtitle !== undefined ? fields.aboutSubtitle : p.about_subtitle,
      fields.location !== undefined ? fields.location : p.location,
      fields.availability !== undefined ? fields.availability : p.availability,
      fields.email !== undefined ? fields.email : p.email,
      fields.phone !== undefined ? fields.phone : p.phone,
      fields.linkedinUrl !== undefined ? fields.linkedinUrl : p.linkedin_url,
      fields.linkedinLabel !== undefined ? fields.linkedinLabel : p.linkedin_label,
      fields.githubUrl !== undefined ? fields.githubUrl : p.github_url,
      fields.githubUsername !== undefined ? fields.githubUsername : p.github_username,
      fields.githubLabel !== undefined ? fields.githubLabel : p.github_label,
      fields.replyTime !== undefined ? fields.replyTime : p.reply_time,
      fields.highlights !== undefined ? JSON.stringify(fields.highlights) : p.highlights_json,
      fields.pillars !== undefined ? JSON.stringify(fields.pillars) : p.pillars_json,
      fields.facts !== undefined ? JSON.stringify(fields.facts) : p.facts_json,
      now
    );
    return getProfileRow();
  }

  function upsertProject(proj) {
    const now = new Date().toISOString();
    const id = proj.id ? Number(proj.id) : null;
    const languagesJson = JSON.stringify(Array.isArray(proj.languages) ? proj.languages : []);
    const topicsJson = JSON.stringify(Array.isArray(proj.topics) ? proj.topics : []);

    if (id) {
      db.prepare(
        `UPDATE projects SET
          name = ?, category = ?, tech = ?, languages_json = ?, topics_json = ?,
          description = ?, image_url = ?, repo_url = ?, live_demo_url = ?,
          github_repo_id = COALESCE(?, github_repo_id),
          github_owner = COALESCE(?, github_owner),
          github_repo_name = COALESCE(?, github_repo_name),
          stars = COALESCE(?, stars),
          last_pushed_at = COALESCE(?, last_pushed_at),
          github_etag = COALESCE(?, github_etag),
          github_status = COALESCE(?, github_status),
          featured = ?, updated_at = ?
        WHERE id = ?`
      ).run(
        proj.name,
        proj.category || 'Web & Marketplace UI',
        proj.tech || '',
        languagesJson,
        topicsJson,
        proj.description || '',
        proj.image || null,
        proj.repoUrl || null,
        proj.liveDemoUrl || null,
        proj.githubRepoId || null,
        proj.githubOwner || null,
        proj.githubRepoName || null,
        typeof proj.stars === 'number' ? proj.stars : null,
        proj.lastUpdated || null,
        proj.githubEtag || null,
        proj.githubStatus || null,
        proj.featured === false ? 0 : 1,
        now,
        id
      );
      return id;
    }

    const baseSlug = slugify(proj.slug || proj.name);
    let uniqueSlug = baseSlug;
    let counter = 1;
    while (db.prepare('SELECT id FROM projects WHERE slug = ?').get(uniqueSlug)) {
      uniqueSlug = `${baseSlug}-${counter++}`;
    }

    const res = db
      .prepare(
        `INSERT INTO projects (
          slug, name, category, tech, languages_json, topics_json, description,
          image_url, repo_url, live_demo_url, github_repo_id, github_owner,
          github_repo_name, stars, last_pushed_at, github_etag, source,
          github_status, featured, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        uniqueSlug,
        proj.name,
        proj.category || 'Web & Marketplace UI',
        proj.tech || '',
        languagesJson,
        topicsJson,
        proj.description || '',
        proj.image || null,
        proj.repoUrl || null,
        proj.liveDemoUrl || null,
        proj.githubRepoId || null,
        proj.githubOwner || null,
        proj.githubRepoName || null,
        typeof proj.stars === 'number' ? proj.stars : 0,
        proj.lastUpdated || now,
        proj.githubEtag || null,
        proj.source || 'manual',
        proj.githubStatus || 'local',
        proj.featured === false ? 0 : 1,
        typeof proj.sortOrder === 'number' ? proj.sortOrder : 100,
        now,
        now
      );
    return Number(res.lastInsertRowid);
  }

  function deleteProject(id) {
    return db.prepare('DELETE FROM projects WHERE id = ?').run(Number(id)).changes > 0;
  }

  function upsertCertificate(cert) {
    const now = new Date().toISOString();
    const id = cert.id ? Number(cert.id) : null;
    const dedupeKey = normalizeCertDedupeKey({
      title: cert.title,
      issuer: cert.issuer,
      date: cert.date,
      credentialId: cert.credentialId,
    });

    if (id) {
      db.prepare(
        `UPDATE certificates SET
          title = ?, issuer = ?, issue_date = ?, category = ?,
          credential_id = ?, credential_url = ?,
          file_url = COALESCE(?, file_url),
          file_type = COALESCE(?, file_type),
          detail = ?, dedupe_key = ?, updated_at = ?
        WHERE id = ?`
      ).run(
        cert.title,
        cert.issuer || '',
        cert.date || '',
        cert.category || 'General',
        cert.credentialId || null,
        cert.credentialUrl || null,
        cert.fileUrl !== undefined ? cert.fileUrl : null,
        cert.fileType !== undefined ? cert.fileType : null,
        cert.detail || '',
        dedupeKey,
        now,
        id
      );
      return { id, duplicate: false };
    }

    const existing = db
      .prepare('SELECT id FROM certificates WHERE dedupe_key = ?')
      .get(dedupeKey);
    if (existing) {
      return { id: existing.id, duplicate: true };
    }

    const res = db
      .prepare(
        `INSERT INTO certificates (
          title, issuer, issue_date, category, credential_id, credential_url,
          file_url, file_type, detail, source, dedupe_key, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        cert.title,
        cert.issuer || '',
        cert.date || '',
        cert.category || 'General',
        cert.credentialId || null,
        cert.credentialUrl || null,
        cert.fileUrl || null,
        cert.fileType || 'none',
        cert.detail || '',
        cert.source || 'manual',
        dedupeKey,
        now,
        now
      );
    return { id: Number(res.lastInsertRowid), duplicate: false };
  }

  function deleteCertificate(id) {
    const existing = db.prepare('SELECT file_url FROM certificates WHERE id = ?').get(Number(id));
    const changes = db.prepare('DELETE FROM certificates WHERE id = ?').run(Number(id)).changes;
    return { deleted: changes > 0, fileUrl: existing ? existing.file_url : null };
  }

  function upsertAchievement(ach) {
    const now = new Date().toISOString();
    const id = ach.id ? Number(ach.id) : null;
    if (id) {
      db.prepare(
        `UPDATE achievements SET
          badge = ?, title = ?, meta = ?, description = ?, date = ?, category = ?, link = ?, updated_at = ?
        WHERE id = ?`
      ).run(
        ach.badge || 'Achievement',
        ach.title,
        ach.meta || '',
        ach.description || '',
        ach.date || '',
        ach.category || 'Academic',
        ach.link || null,
        now,
        id
      );
      return id;
    }
    const res = db
      .prepare(
        `INSERT INTO achievements (badge, title, meta, description, date, category, link, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        ach.badge || 'Achievement',
        ach.title,
        ach.meta || '',
        ach.description || '',
        ach.date || '',
        ach.category || 'Academic',
        ach.link || null,
        0,
        now,
        now
      );
    return Number(res.lastInsertRowid);
  }

  function deleteAchievement(id) {
    return db.prepare('DELETE FROM achievements WHERE id = ?').run(Number(id)).changes > 0;
  }

  function upsertSkill(sk) {
    const id = sk.id ? Number(sk.id) : null;
    const itemsJson = JSON.stringify(Array.isArray(sk.items) ? sk.items : []);
    const appliedJson = JSON.stringify(Array.isArray(sk.appliedIn) ? sk.appliedIn : []);
    if (id) {
      db.prepare(
        'UPDATE skills SET category = ?, summary = ?, items_json = ?, applied_in_json = ? WHERE id = ?'
      ).run(sk.category, sk.summary || '', itemsJson, appliedJson, id);
      return id;
    }
    const res = db
      .prepare(
        'INSERT INTO skills (category, summary, items_json, applied_in_json, sort_order) VALUES (?, ?, ?, ?, ?)'
      )
      .run(sk.category, sk.summary || '', itemsJson, appliedJson, 50);
    return Number(res.lastInsertRowid);
  }

  function deleteSkill(id) {
    return db.prepare('DELETE FROM skills WHERE id = ?').run(Number(id)).changes > 0;
  }

  function updateEducation(edu) {
    const existing = db.prepare('SELECT id FROM education ORDER BY id ASC LIMIT 1').get();
    const courseworkJson = JSON.stringify(Array.isArray(edu.coursework) ? edu.coursework : []);
    const highlightsJson = JSON.stringify(
      Array.isArray(edu.academicHighlights) ? edu.academicHighlights : []
    );
    if (existing) {
      db.prepare(
        `UPDATE education SET
          degree = ?, institution = ?, period = ?, year_level = ?,
          sgpa = ?, cgpa = ?, details = ?, coursework_json = ?, highlights_json = ?
        WHERE id = ?`
      ).run(
        edu.degree || '',
        edu.institution || '',
        edu.period || '',
        edu.yearLevel || '',
        edu.sgpa || '',
        edu.cgpa || '',
        edu.details || '',
        courseworkJson,
        highlightsJson,
        existing.id
      );
      return existing.id;
    }
    const res = db
      .prepare(
        `INSERT INTO education (degree, institution, period, year_level, sgpa, cgpa, details, coursework_json, highlights_json, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
      )
      .run(
        edu.degree || '',
        edu.institution || '',
        edu.period || '',
        edu.yearLevel || '',
        edu.sgpa || '',
        edu.cgpa || '',
        edu.details || '',
        courseworkJson,
        highlightsJson
      );
    return Number(res.lastInsertRowid);
  }

  function upsertExperience(item) {
    const id = item.id ? Number(item.id) : null;
    const pointsJson = JSON.stringify(Array.isArray(item.points) ? item.points : []);
    const isSpot = item.isSpotlight ? 1 : 0;
    if (id) {
      db.prepare(
        `UPDATE experience SET
          period = ?, role = ?, organisation = ?, points_json = ?, type = ?, is_spotlight = ?, summary = ?
        WHERE id = ?`
      ).run(
        item.period || '',
        item.role || item.title || '',
        item.organisation || '',
        pointsJson,
        item.type || (isSpot ? 'Program' : 'Timeline'),
        isSpot,
        item.summary || '',
        id
      );
      return id;
    }
    const res = db
      .prepare(
        `INSERT INTO experience (period, role, organisation, points_json, type, is_spotlight, summary, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0)`
      )
      .run(
        item.period || '',
        item.role || item.title || '',
        item.organisation || '',
        pointsJson,
        item.type || (isSpot ? 'Program' : 'Timeline'),
        isSpot,
        item.summary || ''
      );
    return Number(res.lastInsertRowid);
  }

  function deleteExperience(id) {
    return db.prepare('DELETE FROM experience WHERE id = ?').run(Number(id)).changes > 0;
  }

  /* ----------------------------------------------------------------------
     OAuth Connections, Sessions & Sync History
     ---------------------------------------------------------------------- */
  function saveOAuthConnection({
    provider,
    accountId,
    accountUsername,
    accountName,
    scopes,
    accessToken,
    refreshToken,
    expiresAt,
    metadata,
  }) {
    const now = new Date().toISOString();
    const encAccess = accessToken ? encryptSecret(accessToken, dataDir) : null;
    const encRefresh = refreshToken ? encryptSecret(refreshToken, dataDir) : null;

    db.prepare(
      `INSERT INTO oauth_connections (
        provider, connected, account_id, account_username, account_name,
        scopes, encrypted_access_token, encrypted_refresh_token, expires_at, metadata_json, updated_at
      ) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(provider) DO UPDATE SET
        connected = 1,
        account_id = excluded.account_id,
        account_username = excluded.account_username,
        account_name = excluded.account_name,
        scopes = excluded.scopes,
        encrypted_access_token = COALESCE(excluded.encrypted_access_token, oauth_connections.encrypted_access_token),
        encrypted_refresh_token = COALESCE(excluded.encrypted_refresh_token, oauth_connections.encrypted_refresh_token),
        expires_at = excluded.expires_at,
        metadata_json = excluded.metadata_json,
        updated_at = excluded.updated_at`
    ).run(
      provider,
      accountId || null,
      accountUsername || null,
      accountName || null,
      scopes || '',
      encAccess,
      encRefresh,
      expiresAt || null,
      JSON.stringify(metadata || {}),
      now
    );
  }

  function getOAuthConnection(provider) {
    const row = db.prepare('SELECT * FROM oauth_connections WHERE provider = ?').get(provider);
    if (!row) return null;
    return {
      provider: row.provider,
      connected: Boolean(row.connected),
      accountId: row.account_id,
      accountUsername: row.account_username,
      accountName: row.account_name,
      scopes: row.scopes || '',
      accessToken: decryptSecret(row.encrypted_access_token, dataDir),
      refreshToken: decryptSecret(row.encrypted_refresh_token, dataDir),
      expiresAt: row.expires_at,
      metadata: safeJsonParse(row.metadata_json, {}),
      updatedAt: row.updated_at,
    };
  }

  function disconnectOAuth(provider) {
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE oauth_connections SET
        connected = 0,
        encrypted_access_token = NULL,
        encrypted_refresh_token = NULL,
        scopes = '',
        updated_at = ?
      WHERE provider = ?`
    ).run(now, provider);
  }

  function addSyncLog({
    provider,
    triggerType,
    status,
    newItems = 0,
    updatedItems = 0,
    archivedItems = 0,
    message = '',
    details = {},
  }) {
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO sync_logs (
        provider, trigger_type, status, new_items, updated_items, archived_items, message, details_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      provider,
      triggerType,
      status,
      newItems,
      updatedItems,
      archivedItems,
      message,
      JSON.stringify(details || {}),
      now
    );
  }

  function getSyncOverview() {
    const logs = db
      .prepare('SELECT * FROM sync_logs ORDER BY id DESC LIMIT 25')
      .all()
      .map((r) => ({
        id: r.id,
        provider: r.provider,
        triggerType: r.trigger_type,
        status: r.status,
        newItems: r.new_items,
        updatedItems: r.updated_items,
        archivedItems: r.archived_items,
        message: r.message,
        details: safeJsonParse(r.details_json, {}),
        createdAt: r.created_at,
      }));

    const lastSuccess = db
      .prepare("SELECT created_at, provider, message FROM sync_logs WHERE status = 'success' ORDER BY id DESC LIMIT 1")
      .get();

    const totals = db
      .prepare(
        `SELECT
          COALESCE(SUM(CASE WHEN status IN ('success','partial') THEN new_items ELSE 0 END), 0) AS total_new,
          COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) AS failed_attempts
        FROM sync_logs`
      )
      .get();

    return {
      connections: getPublicConnectionSummary(),
      lastSuccessfulSync: lastSuccess ? lastSuccess.created_at : null,
      lastSuccessDetail: lastSuccess || null,
      newlyDetectedProjects: logs
        .filter((l) => l.provider === 'github' && l.status === 'success')
        .reduce((acc, l) => acc + l.newItems, 0),
      newlyDetectedCertificates: logs
        .filter((l) => l.provider === 'linkedin' && l.status === 'success')
        .reduce((acc, l) => acc + l.newItems, 0),
      failedAttempts: totals ? totals.failed_attempts : 0,
      logs,
    };
  }

  function saveOAuthState(state, provider, ttlMs = 10 * 60 * 1000) {
    const expiresAt = Date.now() + ttlMs;
    db.prepare('INSERT INTO oauth_states (state, provider, expires_at) VALUES (?, ?, ?)').run(
      state,
      provider,
      expiresAt
    );
  }

  function consumeOAuthState(state, provider) {
    const now = Date.now();
    db.prepare('DELETE FROM oauth_states WHERE expires_at < ?').run(now);
    const row = db
      .prepare('SELECT * FROM oauth_states WHERE state = ? AND provider = ?')
      .get(state, provider);
    if (!row) return false;
    db.prepare('DELETE FROM oauth_states WHERE state = ?').run(state);
    return row.expires_at >= now;
  }

  function createSession(tokenHash, ttlMs = 7 * 24 * 60 * 60 * 1000) {
    const now = Date.now();
    db.prepare('DELETE FROM admin_sessions WHERE expires_at < ?').run(now);
    db.prepare('INSERT INTO admin_sessions (token_hash, expires_at, created_at) VALUES (?, ?, ?)').run(
      tokenHash,
      now + ttlMs,
      now
    );
  }

  function hasValidSession(tokenHash) {
    if (!tokenHash) return false;
    const now = Date.now();
    const row = db
      .prepare('SELECT expires_at FROM admin_sessions WHERE token_hash = ?')
      .get(tokenHash);
    if (!row) return false;
    if (row.expires_at < now) {
      db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(tokenHash);
      return false;
    }
    return true;
  }

  function deleteSession(tokenHash) {
    if (!tokenHash) return;
    db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(tokenHash);
  }

  return {
    db,
    dataDir,
    getProfileRow,
    updateProfile,
    listProjects,
    upsertProject,
    deleteProject,
    listCertificates,
    upsertCertificate,
    deleteCertificate,
    listAchievements,
    upsertAchievement,
    deleteAchievement,
    listSkills,
    upsertSkill,
    deleteSkill,
    getEducation,
    updateEducation,
    listExperience,
    upsertExperience,
    deleteExperience,
    saveOAuthConnection,
    getOAuthConnection,
    disconnectOAuth,
    addSyncLog,
    getSyncOverview,
    saveOAuthState,
    consumeOAuthState,
    createSession,
    hasValidSession,
    deleteSession,
    buildPortfolioPayload,
    normalizeCertDedupeKey,
  };
}

module.exports = { createDatabase };
