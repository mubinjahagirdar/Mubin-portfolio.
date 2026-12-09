/* ==========================================================================
   Admin Dashboard Application — Auth, Sync Status, CRUD, GitHub & LinkedIn
   ========================================================================== */

(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  let portfolioData = null;
  let syncStatus = null;
  let toastTimer = null;

  function showToast(msg) {
    const toast = $('#admin-toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 4000);
  }

  async function apiJson(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: {
        ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...(options.headers || {}),
      },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function formatTimestamp(iso) {
    if (!iso) return 'Never';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString();
  }

  function parseCsvCertificates(text) {
    const lines = String(text || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return [];

    const parseCsvLine = (line) => {
      const out = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === ',' && !inQuotes) {
          out.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      out.push(cur.trim());
      return out;
    };

    const firstCols = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
    const hasHeader = firstCols.some((c) => ['name', 'title', 'authority', 'issuer'].includes(c));
    const startIdx = hasHeader ? 1 : 0;
    const items = [];

    for (let i = startIdx; i < lines.length; i += 1) {
      const cols = parseCsvLine(lines[i]);
      if (!cols[0]) continue;
      items.push({
        title: cols[0],
        issuer: cols[1] || '',
        date: cols[2] || '',
        credentialUrl: cols[3] || '',
        credentialId: cols[4] || '',
        category: cols[5] || 'LinkedIn Import',
      });
    }
    return items;
  }

  /* ------------------------------------------------------------------------
     Refresh Dashboard State
     ------------------------------------------------------------------------ */
  async function refreshAll() {
    const [pData, sData] = await Promise.all([
      apiJson('./api/portfolio'),
      apiJson('./api/admin/sync/status'),
    ]);
    portfolioData = pData;
    syncStatus = sData;

    renderSyncStatusPanel();
    renderProjectsTab();
    renderCertificatesTab();
    renderAchievementsTab();
    renderAcademicsTab();
    renderProfileTab();
  }

  /* ------------------------------------------------------------------------
     1. Synchronization Status Panel
     ------------------------------------------------------------------------ */
  function renderSyncStatusPanel() {
    if (!syncStatus) return;

    const kpiStrip = $('#sync-kpi-strip');
    if (kpiStrip) {
      kpiStrip.innerHTML = '';
      const addKpi = (label, value) => {
        const box = document.createElement('div');
        box.className = 'stat-pill';
        const valEl = document.createElement('strong');
        valEl.className = 'stat-pill__value';
        valEl.textContent = value;
        const lblEl = document.createElement('span');
        lblEl.className = 'stat-pill__label';
        lblEl.textContent = label;
        box.append(valEl, lblEl);
        kpiStrip.appendChild(box);
      };

      addKpi(
        'Last Successful Sync',
        syncStatus.lastSuccessfulSync
          ? new Date(syncStatus.lastSuccessfulSync).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })
          : 'None'
      );
      addKpi('Newly Detected Projects', String(syncStatus.newlyDetectedProjects || 0));
      addKpi('Newly Detected Certs', String(syncStatus.newlyDetectedCertificates || 0));
      addKpi('Failed Sync Attempts', String(syncStatus.failedAttempts || 0));
    }

    const lastLabel = $('#sync-last-run-label');
    if (lastLabel) {
      lastLabel.textContent = syncStatus.lastSuccessfulSync
        ? `Last successful sync: ${formatTimestamp(syncStatus.lastSuccessfulSync)} · Auto-sync every ${syncStatus.syncIntervalMinutes}m`
        : `Scheduled sync interval: ${syncStatus.syncIntervalMinutes} minutes`;
    }

    // GitHub Status Card
    const ghConn = (syncStatus.connections && syncStatus.connections.github) || {};
    const ghBadge = $('#gh-status-badge');
    const ghDetail = $('#gh-status-detail');
    const ghConnectBtn = $('#gh-oauth-connect');
    const ghDisconnectBtn = $('#gh-oauth-disconnect');
    const oauthCfg = syncStatus.oauthConfigured || {};

    if (ghBadge) {
      if (ghConn.connected) {
        ghBadge.className = 'status-badge status-badge--ok';
        ghBadge.textContent = `Connected (@${ghConn.username || 'mubinjahagirdar'})`;
      } else if (oauthCfg.githubTokenFallback) {
        ghBadge.className = 'status-badge status-badge--ok';
        ghBadge.textContent = 'PAT Token Active';
      } else {
        ghBadge.className = 'status-badge status-badge--warn';
        ghBadge.textContent = 'Public API Read Mode';
      }
    }

    if (ghDetail) {
      const ghProfile = (portfolioData && portfolioData.contact && portfolioData.contact.githubUsername) || 'mubinjahagirdar';
      ghDetail.textContent = ghConn.connected
        ? `OAuth authenticated as @${ghConn.username} (scopes: ${ghConn.scopes || 'public_repo'}). Two-way repo creation, file upload, and webhooks are enabled.`
        : oauthCfg.github
          ? `OAuth app configured. Currently syncing public repositories for @${ghProfile}. Click "Connect GitHub OAuth" to enable two-way repo writes.`
          : `Syncing public repositories for @${ghProfile} via official GitHub REST API. Add GITHUB_CLIENT_ID & GITHUB_CLIENT_SECRET in .env to enable OAuth login & two-way writes.`;
    }

    if (ghConnectBtn) {
      ghConnectBtn.hidden = Boolean(ghConn.connected);
    }
    if (ghDisconnectBtn) {
      ghDisconnectBtn.hidden = !ghConn.connected;
    }

    // LinkedIn Status Card
    const liConn = (syncStatus.connections && syncStatus.connections.linkedin) || {};
    const liBadge = $('#li-status-badge');
    const liDetail = $('#li-status-detail');
    const liCapsList = $('#li-capabilities-list');
    const liConnectBtn = $('#li-oauth-connect');
    const liDisconnectBtn = $('#li-oauth-disconnect');

    if (liBadge) {
      if (liConn.connected) {
        liBadge.className = 'status-badge status-badge--ok';
        liBadge.textContent = `Connected (${liConn.name || 'LinkedIn'})`;
      } else {
        liBadge.className = 'status-badge status-badge--warn';
        liBadge.textContent = oauthCfg.linkedin ? 'Disconnected' : 'OAuth Not Configured';
      }
    }

    if (liDetail) {
      liDetail.textContent = liConn.connected
        ? `Authenticated via official LinkedIn OpenID Connect (${liConn.username || liConn.name}).`
        : oauthCfg.linkedin
          ? 'LinkedIn OAuth configured. Connect to verify identity and enable official post sharing.'
          : 'Add LINKEDIN_CLIENT_ID & LINKEDIN_CLIENT_SECRET in .env to enable LinkedIn OAuth. Manual certificate upload & CSV/JSON import are active.';
    }

    if (liCapsList && syncStatus.linkedinCapabilities) {
      liCapsList.innerHTML = '';
      (syncStatus.linkedinCapabilities.supportedViaOfficialApi || []).forEach((item) => {
        const li = document.createElement('li');
        li.textContent = `Supported (${item.scope}): ${item.feature} — ${item.active ? 'Active' : 'Needs OAuth'}`;
        liCapsList.appendChild(li);
      });
      (syncStatus.linkedinCapabilities.restrictedByLinkedInPlatform || []).forEach((txt) => {
        const li = document.createElement('li');
        li.textContent = `Restricted by LinkedIn API: ${txt}`;
        liCapsList.appendChild(li);
      });
    }

    if (liConnectBtn) liConnectBtn.hidden = Boolean(liConn.connected);
    if (liDisconnectBtn) liDisconnectBtn.hidden = !liConn.connected;

    // Sync Logs
    const logsList = $('#sync-logs-list');
    if (logsList) {
      logsList.innerHTML = '';
      const logs = Array.isArray(syncStatus.logs) ? syncStatus.logs : [];
      if (logs.length === 0) {
        logsList.textContent = 'No synchronization runs recorded yet.';
      } else {
        logs.forEach((log) => {
          const row = document.createElement('div');
          row.className = 'admin-log-row';
          const top = document.createElement('div');
          top.style.display = 'flex';
          top.style.justifyContent = 'space-between';
          top.style.gap = '0.5rem';

          const badge = document.createElement('strong');
          badge.style.color =
            log.status === 'success'
              ? 'var(--accent-text)'
              : log.status === 'failed'
                ? '#8e1c14'
                : '#7a4b00';
          badge.textContent = `[${log.provider.toUpperCase()} · ${log.triggerType}] ${log.status.toUpperCase()}`;

          const time = document.createElement('span');
          time.style.color = 'var(--muted)';
          time.textContent = formatTimestamp(log.createdAt);

          const msg = document.createElement('span');
          msg.textContent = log.message || '';

          top.append(badge, time);
          row.append(top, msg);
          logsList.appendChild(row);
        });
      }
    }
  }

  /* ------------------------------------------------------------------------
     2. Projects & Two-Way GitHub Tab
     ------------------------------------------------------------------------ */
  function getAllProjects() {
    const groups = (portfolioData && portfolioData.services && portfolioData.services.items) || [];
    const out = [];
    groups.forEach((g) => {
      (g.projects || []).forEach((p) => out.push({ ...p, category: p.category || g.title }));
    });
    return out;
  }

  function renderProjectsTab() {
    const list = $('#admin-projects-list');
    const countEl = $('#admin-proj-count');
    if (!list) return;

    const projects = getAllProjects();
    if (countEl) countEl.textContent = String(projects.length);
    list.innerHTML = '';

    projects.forEach((proj) => {
      const item = document.createElement('div');
      item.className = 'admin-item';

      const head = document.createElement('div');
      head.className = 'admin-item__head';

      const info = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'admin-item__title';
      title.textContent = proj.name;

      const meta = document.createElement('div');
      meta.className = 'admin-item__meta';
      meta.textContent = `${proj.category} · ${proj.tech || 'No tech set'} · Status: ${proj.githubStatus || 'local'}${proj.githubRepoId ? ` (★ ${proj.stars || 0})` : ''}`;

      info.append(title, meta);

      const actions = document.createElement('div');
      actions.className = 'admin-item__actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn--ghost btn--xs';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => {
        $('#proj-id').value = proj.id || '';
        $('#proj-name').value = proj.name || '';
        const catSelect = $('#proj-category');
        if (Array.from(catSelect.options).some((o) => o.value === proj.category)) {
          catSelect.value = proj.category;
        }
        $('#proj-tech').value = proj.tech || '';
        $('#proj-repo-url').value = proj.repoUrl || '';
        $('#proj-demo-url').value = proj.liveDemoUrl || '';
        $('#proj-image').value = proj.image || '';
        $('#proj-desc').value = proj.description || '';
        $('#proj-form-heading').textContent = `Editing: ${proj.name}`;
        $('#proj-name').focus();
      });
      actions.appendChild(editBtn);

      if (proj.githubOwner && proj.githubRepoName) {
        const pushBtn = document.createElement('button');
        pushBtn.type = 'button';
        pushBtn.className = 'btn btn--ghost btn--xs';
        pushBtn.textContent = 'Push Desc/Demo to GitHub';
        pushBtn.addEventListener('click', async () => {
          const ok = window.confirm(
            `Update GitHub repository ${proj.githubOwner}/${proj.githubRepoName} description and homepage using the current portfolio values?`
          );
          if (!ok) return;
          try {
            await apiJson(
              `/api/admin/github/repos/${encodeURIComponent(proj.githubOwner)}/${encodeURIComponent(proj.githubRepoName)}`,
              {
                method: 'PATCH',
                body: JSON.stringify({
                  confirmUpdate: true,
                  description: proj.description,
                  homepage: /^https?:\/\//i.test(proj.liveDemoUrl || '') ? proj.liveDemoUrl : '',
                }),
              }
            );
            showToast(`Updated ${proj.githubOwner}/${proj.githubRepoName} on GitHub.`);
            await refreshAll();
          } catch (err) {
            showToast(err.message);
          }
        });
        actions.appendChild(pushBtn);

        const hookBtn = document.createElement('button');
        hookBtn.type = 'button';
        hookBtn.className = 'btn btn--ghost btn--xs';
        hookBtn.textContent = 'Add Webhook';
        hookBtn.addEventListener('click', async () => {
          const ok = window.confirm(
            `Register push/repository webhook on ${proj.githubOwner}/${proj.githubRepoName}?`
          );
          if (!ok) return;
          try {
            const res = await apiJson(
              `/api/admin/github/repos/${encodeURIComponent(proj.githubOwner)}/${encodeURIComponent(proj.githubRepoName)}/webhook`,
              { method: 'POST' }
            );
            showToast(
              res.alreadyRegistered
                ? 'Webhook was already registered.'
                : 'Webhook registered on GitHub!'
            );
          } catch (err) {
            showToast(err.message);
          }
        });
        actions.appendChild(hookBtn);
      }

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn--ghost btn--xs';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', async () => {
        const ok = window.confirm(`Delete "${proj.name}" from the portfolio database?`);
        if (!ok) return;
        try {
          await apiJson(`/api/admin/projects/${proj.id}`, {
            method: 'DELETE',
            body: JSON.stringify({ confirmDelete: true }),
          });
          showToast(`Deleted "${proj.name}".`);
          await refreshAll();
        } catch (err) {
          showToast(err.message);
        }
      });
      actions.appendChild(delBtn);

      head.append(info, actions);
      item.appendChild(head);
      list.appendChild(item);
    });
  }

  /* ------------------------------------------------------------------------
     3. Certificates & LinkedIn Import / Share Tab
     ------------------------------------------------------------------------ */
  async function handleShareToLinkedIn({ title, shareUrl, defaultPost }) {
    const liConn = syncStatus && syncStatus.connections && syncStatus.connections.linkedin;
    const hasWriteScope =
      liConn &&
      liConn.connected &&
      String(liConn.scopes || '')
        .split(/\s+/)
        .includes('w_member_social');

    if (hasWriteScope) {
      const ok = window.confirm(
        `Publish an official LinkedIn feed post for "${title}"?\n\nNote: LinkedIn does not provide a public API to insert entries into your LinkedIn Certifications profile section — this publishes a share post to your feed.`
      );
      if (ok) {
        try {
          await apiJson('/api/admin/linkedin/share', {
            method: 'POST',
            body: JSON.stringify({ text: defaultPost, shareUrl, title }),
          });
          showToast('Published share post to your LinkedIn feed!');
          return;
        } catch (err) {
          showToast(`LinkedIn API post failed: ${err.message}. Opening Share dialog instead.`);
        }
      }
    }

    try {
      await navigator.clipboard.writeText(defaultPost);
      showToast('Copied ready-to-share LinkedIn post draft to clipboard!');
    } catch {}
    const url = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
      shareUrl || 'https://mubinjahagirdar.github.io/Mubin-portfolio./certificates.html'
    )}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function renderCertificatesTab() {
    const list = $('#admin-certs-list');
    const countEl = $('#admin-cert-count');
    if (!list) return;

    const certs = (portfolioData && portfolioData.profile && portfolioData.profile.certifications) || [];
    if (countEl) countEl.textContent = String(certs.length);
    list.innerHTML = '';

    certs.forEach((cert) => {
      const item = document.createElement('div');
      item.className = 'admin-item';

      const head = document.createElement('div');
      head.className = 'admin-item__head';

      const info = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'admin-item__title';
      title.textContent = cert.title;

      const meta = document.createElement('div');
      meta.className = 'admin-item__meta';
      meta.textContent = `${cert.issuer || 'Unknown issuer'} · ${cert.date || ''} · ${cert.category || 'General'}${cert.fileUrl ? ' · File Attached' : ''}`;

      info.append(title, meta);

      const actions = document.createElement('div');
      actions.className = 'admin-item__actions';

      if (cert.fileUrl || cert.credentialUrl) {
        const viewA = document.createElement('a');
        viewA.className = 'btn btn--ghost btn--xs';
        viewA.href = cert.fileUrl || cert.credentialUrl;
        viewA.target = '_blank';
        viewA.rel = 'noopener noreferrer';
        viewA.textContent = 'View ↗';
        actions.appendChild(viewA);
      }

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn--ghost btn--xs';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => {
        $('#cert-id').value = cert.id || '';
        $('#cert-title').value = cert.title || '';
        $('#cert-issuer').value = cert.issuer || '';
        $('#cert-date').value = cert.date || '';
        $('#cert-category').value = cert.category || '';
        $('#cert-cred-id').value = cert.credentialId || '';
        $('#cert-cred-url').value = cert.credentialUrl || '';
        $('#cert-detail').value = cert.detail || '';
        $('#cert-form-heading').textContent = `Editing: ${cert.title}`;
        $('#cert-title').focus();
      });

      const shareBtn = document.createElement('button');
      shareBtn.type = 'button';
      shareBtn.className = 'btn btn--ghost btn--xs';
      shareBtn.textContent = 'Share on LinkedIn';
      shareBtn.addEventListener('click', () => {
        handleShareToLinkedIn({
          title: cert.title,
          shareUrl:
            cert.credentialUrl ||
            'https://mubinjahagirdar.github.io/Mubin-portfolio./certificates.html',
          defaultPost: `Excited to share that I completed "${cert.title}" from ${cert.issuer} (${cert.date})! ${cert.detail || ''}\n\nView details on my portfolio: https://mubinjahagirdar.github.io/Mubin-portfolio./certificates.html`,
        });
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn--ghost btn--xs';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', async () => {
        if (!window.confirm(`Delete certificate "${cert.title}"?`)) return;
        try {
          await apiJson(`/api/admin/certificates/${cert.id}`, { method: 'DELETE' });
          showToast('Certificate deleted.');
          await refreshAll();
        } catch (err) {
          showToast(err.message);
        }
      });

      actions.append(editBtn, shareBtn, delBtn);
      head.append(info, actions);
      item.appendChild(head);
      list.appendChild(item);
    });
  }

  /* ------------------------------------------------------------------------
     4. Achievements Tab
     ------------------------------------------------------------------------ */
  function renderAchievementsTab() {
    const list = $('#admin-ach-list');
    if (!list) return;

    const items = (portfolioData && portfolioData.profile && portfolioData.profile.achievements) || [];
    list.innerHTML = '';

    items.forEach((ach) => {
      const row = document.createElement('div');
      row.className = 'admin-item';
      const head = document.createElement('div');
      head.className = 'admin-item__head';

      const info = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'admin-item__title';
      title.textContent = `[${ach.badge}] ${ach.title}`;
      const meta = document.createElement('div');
      meta.className = 'admin-item__meta';
      meta.textContent = ach.meta || '';
      info.append(title, meta);

      const actions = document.createElement('div');
      actions.className = 'admin-item__actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn--ghost btn--xs';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => {
        $('#ach-id').value = ach.id || '';
        $('#ach-badge').value = ach.badge || '';
        $('#ach-date').value = ach.date || '';
        $('#ach-title').value = ach.title || '';
        $('#ach-meta').value = ach.meta || '';
        $('#ach-desc').value = ach.description || '';
      });

      const shareBtn = document.createElement('button');
      shareBtn.type = 'button';
      shareBtn.className = 'btn btn--ghost btn--xs';
      shareBtn.textContent = 'Share on LinkedIn';
      shareBtn.addEventListener('click', () => {
        handleShareToLinkedIn({
          title: ach.title,
          shareUrl: 'https://mubinjahagirdar.github.io/Mubin-portfolio./achievements.html',
          defaultPost: `Milestone update: ${ach.title} (${ach.meta}). ${ach.description || ''}\n\nPortfolio: https://mubinjahagirdar.github.io/Mubin-portfolio./achievements.html`,
        });
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn--ghost btn--xs';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', async () => {
        if (!window.confirm(`Delete achievement "${ach.title}"?`)) return;
        await apiJson(`/api/admin/achievements/${ach.id}`, { method: 'DELETE' });
        showToast('Achievement deleted.');
        await refreshAll();
      });

      actions.append(editBtn, shareBtn, delBtn);
      head.append(info, actions);
      row.appendChild(head);
      list.appendChild(row);
    });
  }

  /* ------------------------------------------------------------------------
     5. Skills, Education & Experience Tab
     ------------------------------------------------------------------------ */
  function renderAcademicsTab() {
    const edu = (portfolioData && portfolioData.profile && portfolioData.profile.education) || {};
    $('#edu-form-degree').value = edu.degree || '';
    $('#edu-form-inst').value = edu.institution || '';
    $('#edu-form-period').value = edu.period || '';
    $('#edu-form-year').value = edu.yearLevel || '';
    $('#edu-form-sgpa').value = edu.sgpa || '';
    $('#edu-form-cgpa').value = edu.cgpa || '';
    $('#edu-form-details').value = edu.details || '';
    $('#edu-form-coursework').value = (edu.coursework || []).join(', ');

    const skillsList = $('#admin-skills-list');
    if (skillsList) {
      skillsList.innerHTML = '';
      const skills = (portfolioData && portfolioData.profile && portfolioData.profile.skills) || [];
      skills.forEach((sk) => {
        const row = document.createElement('div');
        row.className = 'admin-item';
        const head = document.createElement('div');
        head.className = 'admin-item__head';

        const info = document.createElement('div');
        const title = document.createElement('div');
        title.className = 'admin-item__title';
        title.textContent = sk.category;
        const meta = document.createElement('div');
        meta.className = 'admin-item__meta';
        meta.textContent = (sk.items || []).join(', ');
        info.append(title, meta);

        const actions = document.createElement('div');
        actions.className = 'admin-item__actions';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn btn--ghost btn--xs';
        editBtn.textContent = 'Edit';
        editBtn.addEventListener('click', () => {
          $('#sk-id').value = sk.id || '';
          $('#sk-category').value = sk.category || '';
          $('#sk-items').value = (sk.items || []).join(', ');
          $('#sk-applied').value = (sk.appliedIn || []).join(', ');
          $('#sk-summary').value = sk.summary || '';
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn--ghost btn--xs';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', async () => {
          if (!window.confirm(`Delete skill category "${sk.category}"?`)) return;
          await apiJson(`/api/admin/skills/${sk.id}`, { method: 'DELETE' });
          showToast('Skill category deleted.');
          await refreshAll();
        });

        actions.append(editBtn, delBtn);
        head.append(info, actions);
        row.appendChild(head);
        skillsList.appendChild(row);
      });
    }

    const expList = $('#admin-exp-list');
    if (expList) {
      expList.innerHTML = '';
      const j = (portfolioData && portfolioData.journey) || {};
      const combined = [
        ...(j.spotlights || []).map((s) => ({ ...s, role: s.title, isSpotlight: true })),
        ...(j.items || []).map((it) => ({ ...it, isSpotlight: false })),
      ];

      combined.forEach((exp) => {
        const row = document.createElement('div');
        row.className = 'admin-item';
        const head = document.createElement('div');
        head.className = 'admin-item__head';

        const info = document.createElement('div');
        const title = document.createElement('div');
        title.className = 'admin-item__title';
        title.textContent = `${exp.isSpotlight ? '[Spotlight] ' : ''}${exp.role}`;
        const meta = document.createElement('div');
        meta.className = 'admin-item__meta';
        meta.textContent = `${exp.period} · ${exp.organisation}`;
        info.append(title, meta);

        const actions = document.createElement('div');
        actions.className = 'admin-item__actions';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn btn--ghost btn--xs';
        editBtn.textContent = 'Edit';
        editBtn.addEventListener('click', () => {
          $('#exp-id').value = exp.id || '';
          $('#exp-period').value = exp.period || '';
          $('#exp-type').value = exp.type || (exp.isSpotlight ? 'Program' : 'Milestone');
          $('#exp-role').value = exp.role || '';
          $('#exp-org').value = exp.organisation || '';
          $('#exp-points').value = exp.isSpotlight
            ? exp.summary || ''
            : (exp.points || []).join('\n');
          $('#exp-spotlight').checked = Boolean(exp.isSpotlight);
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn--ghost btn--xs';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', async () => {
          if (!window.confirm(`Delete experience entry "${exp.role}"?`)) return;
          await apiJson(`/api/admin/experience/${exp.id}`, { method: 'DELETE' });
          showToast('Experience entry deleted.');
          await refreshAll();
        });

        actions.append(editBtn, delBtn);
        head.append(info, actions);
        row.appendChild(head);
        expList.appendChild(row);
      });
    }
  }

  /* ------------------------------------------------------------------------
     6. Profile & Settings Tab
     ------------------------------------------------------------------------ */
  function renderProfileTab() {
    if (!portfolioData) return;
    const hero = portfolioData.hero || {};
    const prof = portfolioData.profile || {};
    const contact = portfolioData.contact || {};

    $('#prof-eyebrow').value = hero.eyebrow || '';
    $('#prof-headline').value = hero.headline || '';
    $('#prof-summary').value = prof.summary || '';
    $('#prof-availability').value = hero.availability || '';
    $('#prof-location').value = (prof.about && prof.about.location) || '';
    $('#prof-email').value = contact.email || '';
    $('#prof-phone').value = contact.phone || '';
    $('#prof-github').value = contact.githubUsername || 'mubinjahagirdar';
    $('#prof-linkedin').value = contact.linkedin || '';
  }

  /* ------------------------------------------------------------------------
     Event Wiring & Bootstrap
     ------------------------------------------------------------------------ */
  function bindWorkspaceEvents() {
    // Tabs
    $$('.admin-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.tab;
        $$('.admin-tab').forEach((t) =>
          t.setAttribute('aria-selected', String(t === tab))
        );
        $$('.admin-tab-panel').forEach((panel) => {
          panel.hidden = panel.id !== `panel-${target}`;
        });
      });
    });

    // Sync Actions
    $('#gh-sync-now').addEventListener('click', async () => {
      try {
        showToast('Syncing repositories from GitHub...');
        const res = await apiJson('/api/admin/sync/github', { method: 'POST' });
        showToast(res.message || 'GitHub sync complete.');
        await refreshAll();
      } catch (err) {
        showToast(`GitHub sync error: ${err.message}`);
      }
    });

    $('#gh-oauth-disconnect').addEventListener('click', async () => {
      if (!window.confirm('Disconnect GitHub OAuth token from this portfolio?')) return;
      await apiJson('/api/oauth/github/disconnect', { method: 'POST' });
      showToast('GitHub OAuth disconnected.');
      await refreshAll();
    });

    $('#li-sync-now').addEventListener('click', async () => {
      try {
        const res = await apiJson('/api/admin/sync/linkedin', { method: 'POST' });
        showToast(res.message || res.error || 'LinkedIn sync checked.');
        await refreshAll();
      } catch (err) {
        showToast(err.message);
      }
    });

    $('#li-oauth-disconnect').addEventListener('click', async () => {
      if (!window.confirm('Disconnect LinkedIn OAuth token from this portfolio?')) return;
      await apiJson('/api/oauth/linkedin/disconnect', { method: 'POST' });
      showToast('LinkedIn OAuth disconnected.');
      await refreshAll();
    });

    // Save Project
    $('#admin-project-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = $('#proj-id').value;
      const body = {
        name: $('#proj-name').value.trim(),
        category: $('#proj-category').value,
        tech: $('#proj-tech').value.trim(),
        repoUrl: $('#proj-repo-url').value.trim(),
        liveDemoUrl: $('#proj-demo-url').value.trim(),
        image: $('#proj-image').value.trim(),
        description: $('#proj-desc').value.trim(),
      };
      try {
        if (id) {
          await apiJson(`/api/admin/projects/${id}`, {
            method: 'PUT',
            body: JSON.stringify(body),
          });
          showToast('Project updated.');
        } else {
          await apiJson('/api/admin/projects', {
            method: 'POST',
            body: JSON.stringify(body),
          });
          showToast('Project added.');
        }
        $('#proj-reset-btn').click();
        await refreshAll();
      } catch (err) {
        showToast(err.message);
      }
    });

    $('#proj-reset-btn').addEventListener('click', () => {
      $('#proj-id').value = '';
      $('#admin-project-form').reset();
      $('#proj-form-heading').textContent = 'Add / Edit Portfolio Project';
    });

    // Two-Way: Create GitHub Repository
    $('#gh-create-repo-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = $('#gh-new-name').value.trim();
      const description = $('#gh-new-desc').value.trim();
      const homepage = $('#gh-new-homepage').value.trim();
      if (!window.confirm(`Create a new public GitHub repository named "${name}"?`)) return;
      try {
        await apiJson('/api/admin/github/repos', {
          method: 'POST',
          body: JSON.stringify({ name, description, homepage, confirmCreate: true }),
        });
        showToast(`Created GitHub repository "${name}"!`);
        $('#gh-create-repo-form').reset();
        await refreshAll();
      } catch (err) {
        showToast(err.message);
      }
    });

    // Two-Way: Upload File to GitHub Repository
    $('#gh-upload-file-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const owner = $('#gh-up-owner').value.trim();
      const repo = $('#gh-up-repo').value.trim();
      const filePath = $('#gh-up-path').value.trim();
      const commitMessage = $('#gh-up-msg').value.trim();
      const file = $('#gh-up-file').files[0];
      if (!file) return;

      if (!window.confirm(`Upload "${filePath}" to GitHub repo ${owner}/${repo}?`)) return;

      const sendUpload = async (confirmOverwrite) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('filePath', filePath);
        fd.append('commitMessage', commitMessage || `Upload ${filePath}`);
        fd.append('confirmOverwrite', String(confirmOverwrite));
        return apiJson(
          `/api/admin/github/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/upload`,
          { method: 'POST', body: fd }
        );
      };

      try {
        await sendUpload(false);
        showToast(`Uploaded ${filePath} to ${owner}/${repo}!`);
        $('#gh-upload-file-form').reset();
      } catch (err) {
        if (err.status === 409 && err.data && err.data.requiresOverwriteConfirmation) {
          const confirmOver = window.confirm(
            `"${filePath}" already exists in ${owner}/${repo}. Do you want to overwrite it?`
          );
          if (confirmOver) {
            await sendUpload(true);
            showToast(`Updated existing file ${filePath} in ${owner}/${repo}!`);
            $('#gh-upload-file-form').reset();
            return;
          }
        }
        showToast(err.message);
      }
    });

    // Save / Upload Certificate
    $('#admin-cert-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = $('#cert-id').value;
      const fd = new FormData();
      fd.append('title', $('#cert-title').value.trim());
      fd.append('issuer', $('#cert-issuer').value.trim());
      fd.append('date', $('#cert-date').value.trim());
      fd.append('category', $('#cert-category').value.trim());
      fd.append('credentialId', $('#cert-cred-id').value.trim());
      fd.append('credentialUrl', $('#cert-cred-url').value.trim());
      fd.append('detail', $('#cert-detail').value.trim());
      const file = $('#cert-file').files[0];
      if (file) fd.append('file', file);

      try {
        await apiJson(id ? `/api/admin/certificates/${id}` : '/api/admin/certificates', {
          method: id ? 'PUT' : 'POST',
          body: fd,
        });
        showToast(id ? 'Certificate updated.' : 'Certificate added.');
        $('#cert-reset-btn').click();
        await refreshAll();
      } catch (err) {
        showToast(err.message);
      }
    });

    $('#cert-reset-btn').addEventListener('click', () => {
      $('#cert-id').value = '';
      $('#admin-cert-form').reset();
      $('#cert-form-heading').textContent = 'Add / Upload Certificate';
    });

    // Manual Bulk Import Certificates (JSON or CSV)
    $('#cert-import-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const raw = $('#cert-import-text').value.trim();
      if (!raw) return;

      let items;
      if (raw.startsWith('[') || raw.startsWith('{')) {
        try {
          const parsed = JSON.parse(raw);
          items = Array.isArray(parsed) ? parsed : [parsed];
        } catch (err) {
          showToast(`Invalid JSON: ${err.message}`);
          return;
        }
      } else {
        items = parseCsvCertificates(raw);
      }

      if (!items.length) {
        showToast('No certificate rows parsed from input.');
        return;
      }

      try {
        const res = await apiJson('/api/admin/certificates/import', {
          method: 'POST',
          body: JSON.stringify({ items }),
        });
        showToast(
          `Imported ${res.imported} certificates (${res.skippedDuplicates} duplicates skipped).`
        );
        $('#cert-import-text').value = '';
        await refreshAll();
      } catch (err) {
        showToast(err.message);
      }
    });

    // Save Achievement
    $('#admin-ach-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = $('#ach-id').value;
      const body = {
        badge: $('#ach-badge').value.trim(),
        date: $('#ach-date').value.trim(),
        title: $('#ach-title').value.trim(),
        meta: $('#ach-meta').value.trim(),
        description: $('#ach-desc').value.trim(),
      };
      await apiJson(id ? `/api/admin/achievements/${id}` : '/api/admin/achievements', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(body),
      });
      showToast(id ? 'Achievement updated.' : 'Achievement added.');
      $('#ach-reset-btn').click();
      await refreshAll();
    });

    $('#ach-reset-btn').addEventListener('click', () => {
      $('#ach-id').value = '';
      $('#admin-ach-form').reset();
    });

    // Save Education
    $('#admin-edu-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const edu = (portfolioData && portfolioData.profile && portfolioData.profile.education) || {};
      await apiJson('/api/admin/education', {
        method: 'PUT',
        body: JSON.stringify({
          degree: $('#edu-form-degree').value.trim(),
          institution: $('#edu-form-inst').value.trim(),
          period: $('#edu-form-period').value.trim(),
          yearLevel: $('#edu-form-year').value.trim(),
          sgpa: $('#edu-form-sgpa').value.trim(),
          cgpa: $('#edu-form-cgpa').value.trim(),
          details: $('#edu-form-details').value.trim(),
          coursework: $('#edu-form-coursework')
            .value.split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          academicHighlights: edu.academicHighlights || [],
        }),
      });
      showToast('Education updated.');
      await refreshAll();
    });

    // Save Skill Group
    $('#admin-skill-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = $('#sk-id').value;
      const body = {
        category: $('#sk-category').value.trim(),
        items: $('#sk-items')
          .value.split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        appliedIn: $('#sk-applied')
          .value.split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        summary: $('#sk-summary').value.trim(),
      };
      await apiJson(id ? `/api/admin/skills/${id}` : '/api/admin/skills', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(body),
      });
      showToast(id ? 'Skill domain updated.' : 'Skill domain added.');
      $('#sk-reset-btn').click();
      await refreshAll();
    });

    $('#sk-reset-btn').addEventListener('click', () => {
      $('#sk-id').value = '';
      $('#admin-skill-form').reset();
    });

    // Save Experience
    $('#admin-exp-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = $('#exp-id').value;
      const isSpotlight = $('#exp-spotlight').checked;
      const lines = $('#exp-points')
        .value.split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      const body = {
        period: $('#exp-period').value.trim(),
        type: $('#exp-type').value.trim(),
        role: $('#exp-role').value.trim(),
        organisation: $('#exp-org').value.trim(),
        isSpotlight,
        summary: isSpotlight ? lines.join(' ') : '',
        points: isSpotlight ? [] : lines,
      };
      await apiJson(id ? `/api/admin/experience/${id}` : '/api/admin/experience', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(body),
      });
      showToast(id ? 'Experience updated.' : 'Experience added.');
      $('#exp-reset-btn').click();
      await refreshAll();
    });

    $('#exp-reset-btn').addEventListener('click', () => {
      $('#exp-id').value = '';
      $('#admin-exp-form').reset();
    });

    // Save Profile
    $('#admin-profile-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const ghUser = $('#prof-github').value.trim() || 'mubinjahagirdar';
      await apiJson('/api/admin/profile', {
        method: 'PUT',
        body: JSON.stringify({
          eyebrow: $('#prof-eyebrow').value.trim(),
          headline: $('#prof-headline').value.trim(),
          summary: $('#prof-summary').value.trim(),
          availability: $('#prof-availability').value.trim(),
          location: $('#prof-location').value.trim(),
          email: $('#prof-email').value.trim(),
          phone: $('#prof-phone').value.trim(),
          githubUsername: ghUser,
          githubUrl: `https://github.com/${ghUser}`,
          githubLabel: `github.com/${ghUser}`,
          linkedinUrl: $('#prof-linkedin').value.trim(),
        }),
      });
      showToast('Profile settings saved.');
      await refreshAll();
    });
  }

  async function initAdmin() {
    if (!/^https?:$/i.test(window.location.protocol)) {
      $('#admin-backend-offline').hidden = false;
      return;
    }

    let session;
    try {
      session = await apiJson('./api/auth/session');
    } catch {
      $('#admin-backend-offline').hidden = false;
      return;
    }

    const loginSection = $('#admin-login-section');
    const workspace = $('#admin-workspace');
    const logoutBtn = $('#admin-logout-btn');

    const params = new URLSearchParams(window.location.search);
    const oauthMsg = params.get('error') || params.get('status');
    const oauthAlert = $('#admin-oauth-alert');
    if (oauthAlert && oauthMsg) {
      oauthAlert.hidden = false;
      if (params.get('status') === 'connected') {
        oauthAlert.textContent = `${(params.get('oauth') || 'Account').toUpperCase()} connected successfully via OAuth!`;
      } else {
        oauthAlert.className = 'admin-banner admin-banner--error';
        oauthAlert.textContent = `OAuth notice: ${oauthMsg}. Check .env credentials and callback URL configuration.`;
      }
    }

    if (session.usingDefaultPassword) {
      $('#default-password-warning').hidden = false;
    }

    bindWorkspaceEvents();

    const enterWorkspace = async () => {
      loginSection.hidden = true;
      workspace.hidden = false;
      logoutBtn.hidden = false;
      await refreshAll();
    };

    if (session.authenticated) {
      await enterWorkspace();
    } else {
      loginSection.hidden = false;
    }

    $('#admin-login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('#admin-login-error');
      errEl.hidden = true;
      try {
        await apiJson('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ password: $('#admin-password-input').value }),
        });
        $('#admin-password-input').value = '';
        await enterWorkspace();
      } catch (err) {
        errEl.textContent = err.message;
        errEl.hidden = false;
      }
    });

    logoutBtn.addEventListener('click', async () => {
      await apiJson('/api/auth/logout', { method: 'POST' });
      workspace.hidden = true;
      logoutBtn.hidden = true;
      loginSection.hidden = false;
      showToast('Signed out.');
    });
  }

  document.addEventListener('DOMContentLoaded', initAdmin);
})();
