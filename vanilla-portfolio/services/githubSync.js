/* ==========================================================================
   GitHub OAuth, REST API Sync & Two-Way Repository Management
   ========================================================================== */

'use strict';

const GITHUB_API = 'https://api.github.com';

function buildGitHubHeaders(token, etag = null) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Mubin-Portfolio-Sync/1.0',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (etag) headers['If-None-Match'] = etag;
  return headers;
}

function getGitHubAuthUrl({ clientId, redirectUri, state }) {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: 'public_repo read:user admin:repo_hook',
    state,
  });
  return `https://github.com/login/oauth/authorize?${params.toString()}`;
}

async function exchangeGitHubCode({ clientId, clientSecret, code, redirectUri }) {
  const res = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri,
    }),
  });
  const tokenData = await res.json();
  if (!res.ok || tokenData.error || !tokenData.access_token) {
    throw new Error(tokenData.error_description || tokenData.error || 'GitHub OAuth failed');
  }

  const userRes = await fetch(`${GITHUB_API}/user`, {
    headers: buildGitHubHeaders(tokenData.access_token),
  });
  if (!userRes.ok) {
    throw new Error(`Failed to fetch GitHub user profile (${userRes.status})`);
  }
  const user = await userRes.json();

  return {
    accessToken: tokenData.access_token,
    scopes: tokenData.scope || '',
    user: {
      id: String(user.id),
      username: user.login,
      name: user.name || user.login,
      avatarUrl: user.avatar_url,
      profileUrl: user.html_url,
      publicRepos: user.public_repos,
    },
  };
}

function classifyRepoCategory(repo, languages) {
  const text = `${repo.name || ''} ${repo.description || ''} ${(repo.topics || []).join(' ')} ${languages.join(' ')}`.toLowerCase();
  if (/(?:^|[^a-z0-9])(c\+\+|cpp)(?:[^a-z0-9]|$)/.test(text) || repo.language === 'C' || repo.language === 'C++') {
    return 'C / C++ & Systems';
  }
  if (/(?:^|[^a-z0-9])(ai|ml|loan|bfsi|fraud|cyber|security|hack|nlp|llm)(?:[^a-z0-9]|$)/.test(text)) {
    return 'AI, BFSI & Cybersecurity';
  }
  return 'Web & Marketplace UI';
}

function normalizeProjectKey(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function extractFirstReadmeImage(markdown, owner, repoName, branch) {
  if (!markdown || typeof markdown !== 'string') return null;

  const candidates = [];
  const mdRegex = /!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  const htmlRegex = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi;

  let m;
  while ((m = mdRegex.exec(markdown)) !== null) candidates.push(m[1]);
  while ((m = htmlRegex.exec(markdown)) !== null) candidates.push(m[1]);

  for (const rawUrl of candidates) {
    const clean = rawUrl.trim();
    if (!clean || /^data:/i.test(clean)) continue;
    // Skip shields.io / status badges
    if (/shields\.io|badgen\.net|badge|github\.com\/.*\/workflows/i.test(clean)) continue;

    if (/^https?:\/\//i.test(clean)) {
      // Only embed external README images from GitHub-hosted image CDNs to avoid ORB/CORS blocks
      if (/^https:\/\/(raw\.githubusercontent\.com|user-images\.githubusercontent\.com|github\.com\/.*\/assets\/)/i.test(clean)) {
        return clean;
      }
      continue;
    }
    const rel = clean.replace(/^\.?\//, '');
    return `https://raw.githubusercontent.com/${owner}/${repoName}/${branch || 'main'}/${rel}`;
  }
  return null;
}

async function fetchRepoDetails(repo, token) {
  const owner = repo.owner && repo.owner.login;
  const name = repo.name;
  let languages = repo.language ? [repo.language] : [];
  let imageUrl = null;

  try {
    const langRes = await fetch(`${GITHUB_API}/repos/${owner}/${name}/languages`, {
      headers: buildGitHubHeaders(token),
    });
    if (langRes.ok) {
      const langMap = await langRes.json();
      const keys = Object.keys(langMap);
      if (keys.length > 0) languages = keys;
    }
  } catch {
    // Non-fatal; keep primary language
  }

  try {
    const readmeRes = await fetch(`${GITHUB_API}/repos/${owner}/${name}/readme`, {
      headers: {
        ...buildGitHubHeaders(token),
        Accept: 'application/vnd.github.raw+json',
      },
    });
    if (readmeRes.ok) {
      const md = await readmeRes.text();
      imageUrl = extractFirstReadmeImage(md, owner, name, repo.default_branch);
    }
  } catch {
    // Non-fatal; repo may have no README
  }

  return { languages, imageUrl };
}

async function syncGitHubRepositories(dbStore, { triggerType = 'manual' } = {}) {
  const profile = dbStore.getProfileRow();
  const conn = dbStore.getOAuthConnection('github');
  const token = (conn && conn.accessToken) || process.env.GITHUB_TOKEN || null;
  const username =
    (conn && conn.accountUsername) ||
    (profile && profile.github_username) ||
    process.env.GITHUB_USERNAME ||
    'mubinjahagirdar';

  try {
    const endpoint =
      conn && conn.connected && conn.accessToken
        ? `${GITHUB_API}/user/repos?visibility=public&affiliation=owner&per_page=100&sort=updated`
        : `${GITHUB_API}/users/${encodeURIComponent(username)}/repos?type=owner&per_page=100&sort=updated`;

    const res = await fetch(endpoint, { headers: buildGitHubHeaders(token) });
    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`GitHub API HTTP ${res.status}: ${errBody.slice(0, 180)}`);
    }

    const repos = await res.json();
    if (!Array.isArray(repos)) {
      throw new Error('Unexpected response format from GitHub repositories API');
    }

    const existingProjects = dbStore.listProjects(true);
    const byRepoId = new Map();
    const byNormalizedName = new Map();
    existingProjects.forEach((p) => {
      if (p.githubRepoId) byRepoId.set(Number(p.githubRepoId), p);
      if (!p.githubRepoId && p.name) {
        byNormalizedName.set(normalizeProjectKey(p.name), p);
      }
    });

    const seenRepoIds = new Set();
    let newItems = 0;
    let updatedItems = 0;
    let archivedItems = 0;

    for (const repo of repos) {
      if (repo.private) continue;
      seenRepoIds.add(Number(repo.id));

      const existing =
        byRepoId.get(Number(repo.id)) ||
        byNormalizedName.get(normalizeProjectKey(repo.name)) ||
        null;

      const repoUpdatedAt = repo.pushed_at || repo.updated_at;
      const upstreamStatus = repo.archived ? 'archived' : 'active';

      // Avoid fetching README/languages again if repo timestamp & stars haven't changed
      const isUnchanged =
        existing &&
        existing.githubRepoId === Number(repo.id) &&
        existing.lastUpdated === repoUpdatedAt &&
        existing.stars === (repo.stargazers_count || 0) &&
        existing.githubStatus === upstreamStatus &&
        existing.description === (repo.description || existing.description);

      if (isUnchanged) continue;

      const { languages, imageUrl } = await fetchRepoDetails(repo, token);
      const topics = Array.isArray(repo.topics) ? repo.topics : [];
      const techLabel = [...new Set([...languages, ...topics.slice(0, 3)])].join(' · ') || 'GitHub';
      const category = existing ? existing.category : classifyRepoCategory(repo, languages);

      const defaultFallbackImg =
        category === 'C / C++ & Systems'
          ? './assets/images/proj-linux.jpg'
          : category === 'AI, BFSI & Cybersecurity'
            ? './assets/images/proj-riscv.jpg'
            : './assets/images/proj-esp32.jpg';

      const payload = {
        id: existing ? existing.id : null,
        name: existing ? existing.name : repo.name,
        category,
        tech: techLabel,
        languages,
        topics,
        description:
          repo.description ||
          (existing && existing.description) ||
          `Public ${languages[0] || 'software'} repository by ${username}.`,
        image: imageUrl || (existing && existing.image) || defaultFallbackImg,
        repoUrl: repo.html_url,
        liveDemoUrl:
          repo.homepage ||
          (existing && existing.liveDemoUrl && !/^\.\/contact\.html$/i.test(existing.liveDemoUrl)
            ? existing.liveDemoUrl
            : ''),
        githubRepoId: Number(repo.id),
        githubOwner: repo.owner ? repo.owner.login : username,
        githubRepoName: repo.name,
        stars: repo.stargazers_count || 0,
        lastUpdated: repoUpdatedAt,
        source: existing && existing.source === 'manual' ? 'manual' : 'github',
        githubStatus: upstreamStatus,
        featured: true,
      };

      dbStore.upsertProject(payload);
      if (!existing) {
        newItems += 1;
      } else {
        updatedItems += 1;
        if (upstreamStatus === 'archived' && existing.githubStatus !== 'archived') {
          archivedItems += 1;
        }
      }
    }

    // Mark GitHub-tracked projects removed upstream as deleted_upstream (preserving records)
    existingProjects.forEach((proj) => {
      if (
        proj.githubRepoId &&
        !seenRepoIds.has(Number(proj.githubRepoId)) &&
        proj.githubStatus !== 'deleted_upstream'
      ) {
        dbStore.upsertProject({
          ...proj,
          githubStatus: 'deleted_upstream',
        });
        archivedItems += 1;
      }
    });

    const summaryMsg = `Synced ${seenRepoIds.size} public repositories for @${username} (${newItems} new, ${updatedItems} updated, ${archivedItems} archived/removed).`;
    dbStore.addSyncLog({
      provider: 'github',
      triggerType,
      status: 'success',
      newItems,
      updatedItems,
      archivedItems,
      message: summaryMsg,
      details: { username, repoCount: seenRepoIds.size, authenticated: Boolean(token) },
    });

    return {
      ok: true,
      username,
      repoCount: seenRepoIds.size,
      newItems,
      updatedItems,
      archivedItems,
      message: summaryMsg,
    };
  } catch (err) {
    dbStore.addSyncLog({
      provider: 'github',
      triggerType,
      status: 'failed',
      message: err.message,
      details: { username },
    });
    return { ok: false, error: err.message };
  }
}

/* ------------------------------------------------------------------------
   Two-Way GitHub Write Actions (Strict confirmation & no silent overwrites)
   ------------------------------------------------------------------------ */
async function createGitHubRepository(token, { name, description, homepage, isPrivate = false, autoInit = true }) {
  if (!token) throw new Error('GitHub OAuth connection or token required');
  if (!name || !/^[a-zA-Z0-9._-]+$/.test(name)) {
    throw new Error('Invalid repository name');
  }

  const res = await fetch(`${GITHUB_API}/user/repos`, {
    method: 'POST',
    headers: {
      ...buildGitHubHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name,
      description: description || '',
      homepage: homepage || '',
      private: Boolean(isPrivate),
      auto_init: Boolean(autoInit),
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || `GitHub create repository failed (${res.status})`);
  }
  return data;
}

async function updateGitHubRepository(token, { owner, repo, description, homepage, topics }) {
  if (!token) throw new Error('GitHub OAuth connection or token required');
  const res = await fetch(`${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, {
    method: 'PATCH',
    headers: {
      ...buildGitHubHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      description: description !== undefined ? description : undefined,
      homepage: homepage !== undefined ? homepage : undefined,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || `GitHub update repository failed (${res.status})`);
  }

  if (Array.isArray(topics)) {
    await fetch(`${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/topics`, {
      method: 'PUT',
      headers: {
        ...buildGitHubHeaders(token),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ names: topics.map((t) => String(t).toLowerCase().replace(/[^a-z0-9-]/g, '-')) }),
    });
  }
  return data;
}

async function uploadFileToGitHubRepo(
  token,
  { owner, repo, filePath, contentBase64, commitMessage, branch, confirmOverwrite = false }
) {
  if (!token) throw new Error('GitHub OAuth connection or token required');
  const cleanPath = String(filePath || '').replace(/^\/+/, '');
  if (!cleanPath || cleanPath.includes('..')) {
    throw new Error('Invalid repository file path');
  }

  const targetUrl = `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${cleanPath
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`;

  // Check whether the file already exists upstream before writing
  let existingSha = null;
  const checkRes = await fetch(
    branch ? `${targetUrl}?ref=${encodeURIComponent(branch)}` : targetUrl,
    { headers: buildGitHubHeaders(token) }
  );
  if (checkRes.ok) {
    const existingData = await checkRes.json();
    existingSha = existingData.sha || null;
    if (existingSha && !confirmOverwrite) {
      const err = new Error(`File "${cleanPath}" already exists in ${owner}/${repo}. Overwrite confirmation required.`);
      err.code = 'OVERWRITE_CONFIRM_REQUIRED';
      err.existingSha = existingSha;
      throw err;
    }
  }

  const body = {
    message: commitMessage || `Add ${cleanPath} via portfolio dashboard`,
    content: contentBase64,
  };
  if (existingSha) body.sha = existingSha;
  if (branch) body.branch = branch;

  const putRes = await fetch(targetUrl, {
    method: 'PUT',
    headers: {
      ...buildGitHubHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const putData = await putRes.json();
  if (!putRes.ok) {
    throw new Error(putData.message || `GitHub file upload failed (${putRes.status})`);
  }
  return putData;
}

async function registerRepoWebhook(token, { owner, repo, webhookUrl, secret }) {
  if (!token) throw new Error('GitHub OAuth connection or token required');
  if (!webhookUrl || !/^https?:\/\//i.test(webhookUrl)) {
    throw new Error('Valid PUBLIC_BASE_URL is required to register a GitHub webhook');
  }

  const hooksUrl = `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/hooks`;
  const listRes = await fetch(hooksUrl, { headers: buildGitHubHeaders(token) });
  if (listRes.ok) {
    const existingHooks = await listRes.json();
    if (Array.isArray(existingHooks)) {
      const match = existingHooks.find((h) => h.config && h.config.url === webhookUrl);
      if (match) return { alreadyRegistered: true, hook: match };
    }
  }

  const createRes = await fetch(hooksUrl, {
    method: 'POST',
    headers: {
      ...buildGitHubHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'web',
      active: true,
      events: ['push', 'repository'],
      config: {
        url: webhookUrl,
        content_type: 'json',
        secret: secret || '',
        insecure_ssl: '0',
      },
    }),
  });
  const data = await createRes.json();
  if (!createRes.ok) {
    throw new Error(data.message || `Failed to register webhook (${createRes.status})`);
  }
  return { alreadyRegistered: false, hook: data };
}

module.exports = {
  getGitHubAuthUrl,
  exchangeGitHubCode,
  syncGitHubRepositories,
  createGitHubRepository,
  updateGitHubRepository,
  uploadFileToGitHubRepo,
  registerRepoWebhook,
};
