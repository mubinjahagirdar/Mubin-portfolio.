/* ==========================================================================
   Portfolio Backend Server — Node.js + SQLite + GitHub & LinkedIn Sync
   ========================================================================== */

'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { createDatabase } = require('./db');
const {
  hashToken,
  randomToken,
  safeEqual,
  verifyGitHubWebhookSignature,
} = require('./services/crypto');
const {
  readRawBody,
  parseMultipart,
  detectAllowedCertificateFile,
} = require('./services/multipart');
const {
  getGitHubAuthUrl,
  exchangeGitHubCode,
  syncGitHubRepositories,
  createGitHubRepository,
  updateGitHubRepository,
  uploadFileToGitHubRepo,
  registerRepoWebhook,
} = require('./services/githubSync');
const {
  getLinkedInCapabilities,
  getLinkedInAuthUrl,
  exchangeLinkedInCode,
  syncLinkedInIdentity,
  publishLinkedInPost,
} = require('./services/linkedinSync');

const ROOT_DIR = __dirname;

function loadDotEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadDotEnv(path.join(ROOT_DIR, '.env'));

const PORT = Number(process.env.PORT || 8080);
const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads', 'certificates');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const dbStore = createDatabase(ROOT_DIR);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.ico': 'image/x-icon',
};

const BLOCKED_STATIC_PREFIXES = ['/data/', '/services/', '/db.js', '/server.js', '/.env', '/.git'];

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function sendRedirect(res, location) {
  res.writeHead(302, { Location: location });
  res.end();
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx === -1) return;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  });
  return out;
}

function getBaseUrl(req) {
  if (process.env.PUBLIC_BASE_URL) {
    return process.env.PUBLIC_BASE_URL.replace(/\/+$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || 'http';
  const host = req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function getAdminPassword() {
  return process.env.ADMIN_PASSWORD || 'MubinAdmin@2026';
}

function isUsingDefaultAdminPassword() {
  return !process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD === 'change-this-admin-password';
}

function isAuthenticated(req) {
  const cookies = parseCookies(req);
  const token = cookies.mj_admin_session;
  if (!token) return false;
  return dbStore.hasValidSession(hashToken(token));
}

function requireAdmin(req, res) {
  if (!isAuthenticated(req)) {
    sendJson(res, 401, { error: 'Admin authentication required' });
    return false;
  }
  return true;
}

async function readJsonBody(req) {
  const raw = await readRawBody(req, 2 * 1024 * 1024);
  const text = raw.toString('utf8').trim();
  if (!text) return {};
  return JSON.parse(text);
}

function saveUploadedCertFile(file) {
  const allowed = detectAllowedCertificateFile(file);
  if (!allowed) {
    throw new Error('Only valid PDF, PNG, JPG, or WEBP certificate files are allowed');
  }
  const safeStem = path
    .basename(file.originalName, path.extname(file.originalName))
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .slice(0, 48) || 'certificate';
  const filename = `${Date.now()}-${randomToken(4)}-${safeStem}${allowed.ext}`;
  const destPath = path.join(UPLOADS_DIR, filename);
  fs.writeFileSync(destPath, file.data);
  return {
    fileUrl: `./uploads/certificates/${filename}`,
    fileType: allowed.fileType,
  };
}

function getConfiguredWriteToken() {
  const conn = dbStore.getOAuthConnection('github');
  return (conn && conn.accessToken) || process.env.GITHUB_TOKEN || null;
}

function getOAuthConfiguredFlags() {
  return {
    github: Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET),
    githubTokenFallback: Boolean(process.env.GITHUB_TOKEN),
    linkedin: Boolean(process.env.LINKEDIN_CLIENT_ID && process.env.LINKEDIN_CLIENT_SECRET),
    webhookSecret: Boolean(process.env.GITHUB_WEBHOOK_SECRET),
  };
}

/* ==========================================================================
   HTTP Request Router
   ========================================================================== */
async function handleRequest(req, res) {
  const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(parsedUrl.pathname);
  const method = (req.method || 'GET').toUpperCase();

  // Security headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  try {
    /* ------------------------------------------------------------------
       Public API Endpoints
       ------------------------------------------------------------------ */
    if (method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        database: 'sqlite',
        syncIntervalMinutes: Number(process.env.SYNC_INTERVAL_MINUTES || 30),
      });
    }

    if (method === 'GET' && pathname === '/api/portfolio') {
      return sendJson(res, 200, dbStore.buildPortfolioPayload());
    }

    /* ------------------------------------------------------------------
       Auth Endpoints
       ------------------------------------------------------------------ */
    if (method === 'GET' && pathname === '/api/auth/session') {
      return sendJson(res, 200, {
        authenticated: isAuthenticated(req),
        usingDefaultPassword: isUsingDefaultAdminPassword(),
        oauthConfigured: getOAuthConfiguredFlags(),
      });
    }

    if (method === 'POST' && pathname === '/api/auth/login') {
      const body = await readJsonBody(req);
      const expected = getAdminPassword();
      if (!body.password || !safeEqual(String(body.password), String(expected))) {
        return sendJson(res, 401, { error: 'Invalid admin password' });
      }
      const token = randomToken(32);
      dbStore.createSession(hashToken(token));
      const secureFlag = getBaseUrl(req).startsWith('https://') ? '; Secure' : '';
      return sendJson(
        res,
        200,
        {
          authenticated: true,
          usingDefaultPassword: isUsingDefaultAdminPassword(),
        },
        {
          'Set-Cookie': `mj_admin_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${7 * 24 * 60 * 60}${secureFlag}`,
        }
      );
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      const cookies = parseCookies(req);
      if (cookies.mj_admin_session) {
        dbStore.deleteSession(hashToken(cookies.mj_admin_session));
      }
      return sendJson(
        res,
        200,
        { authenticated: false },
        { 'Set-Cookie': 'mj_admin_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0' }
      );
    }

    /* ------------------------------------------------------------------
       OAuth Flows (GitHub & LinkedIn)
       ------------------------------------------------------------------ */
    if (method === 'GET' && pathname === '/api/oauth/github/start') {
      if (!isAuthenticated(req)) {
        return sendRedirect(res, '/admin.html?error=auth_required');
      }
      if (!process.env.GITHUB_CLIENT_ID || !process.env.GITHUB_CLIENT_SECRET) {
        return sendRedirect(res, '/admin.html?oauth=github&error=missing_github_oauth_env');
      }
      const state = randomToken(24);
      dbStore.saveOAuthState(state, 'github');
      const redirectUri = `${getBaseUrl(req)}/api/oauth/github/callback`;
      return sendRedirect(
        res,
        getGitHubAuthUrl({
          clientId: process.env.GITHUB_CLIENT_ID,
          redirectUri,
          state,
        })
      );
    }

    if (method === 'GET' && pathname === '/api/oauth/github/callback') {
      const code = parsedUrl.searchParams.get('code');
      const state = parsedUrl.searchParams.get('state');
      const oauthErr = parsedUrl.searchParams.get('error');
      if (oauthErr) {
        return sendRedirect(res, `/admin.html?oauth=github&error=${encodeURIComponent(oauthErr)}`);
      }
      if (!code || !state || !dbStore.consumeOAuthState(state, 'github')) {
        return sendRedirect(res, '/admin.html?oauth=github&error=invalid_state');
      }
      const redirectUri = `${getBaseUrl(req)}/api/oauth/github/callback`;
      const result = await exchangeGitHubCode({
        clientId: process.env.GITHUB_CLIENT_ID,
        clientSecret: process.env.GITHUB_CLIENT_SECRET,
        code,
        redirectUri,
      });
      dbStore.saveOAuthConnection({
        provider: 'github',
        accountId: result.user.id,
        accountUsername: result.user.username,
        accountName: result.user.name,
        scopes: result.scopes,
        accessToken: result.accessToken,
        metadata: {
          avatarUrl: result.user.avatarUrl,
          profileUrl: result.user.profileUrl,
          publicRepos: result.user.publicRepos,
        },
      });
      await syncGitHubRepositories(dbStore, { triggerType: 'oauth' });
      return sendRedirect(res, '/admin.html?oauth=github&status=connected');
    }

    if (method === 'POST' && pathname === '/api/oauth/github/disconnect') {
      if (!requireAdmin(req, res)) return;
      dbStore.disconnectOAuth('github');
      return sendJson(res, 200, { ok: true, provider: 'github', connected: false });
    }

    if (method === 'GET' && pathname === '/api/oauth/linkedin/start') {
      if (!isAuthenticated(req)) {
        return sendRedirect(res, '/admin.html?error=auth_required');
      }
      if (!process.env.LINKEDIN_CLIENT_ID || !process.env.LINKEDIN_CLIENT_SECRET) {
        return sendRedirect(res, '/admin.html?oauth=linkedin&error=missing_linkedin_oauth_env');
      }
      const state = randomToken(24);
      dbStore.saveOAuthState(state, 'linkedin');
      const redirectUri = `${getBaseUrl(req)}/api/oauth/linkedin/callback`;
      return sendRedirect(
        res,
        getLinkedInAuthUrl({
          clientId: process.env.LINKEDIN_CLIENT_ID,
          redirectUri,
          state,
          scopes: process.env.LINKEDIN_SCOPES || 'openid profile email',
        })
      );
    }

    if (method === 'GET' && pathname === '/api/oauth/linkedin/callback') {
      const code = parsedUrl.searchParams.get('code');
      const state = parsedUrl.searchParams.get('state');
      const oauthErr = parsedUrl.searchParams.get('error');
      if (oauthErr) {
        return sendRedirect(res, `/admin.html?oauth=linkedin&error=${encodeURIComponent(oauthErr)}`);
      }
      if (!code || !state || !dbStore.consumeOAuthState(state, 'linkedin')) {
        return sendRedirect(res, '/admin.html?oauth=linkedin&error=invalid_state');
      }
      const redirectUri = `${getBaseUrl(req)}/api/oauth/linkedin/callback`;
      const result = await exchangeLinkedInCode({
        clientId: process.env.LINKEDIN_CLIENT_ID,
        clientSecret: process.env.LINKEDIN_CLIENT_SECRET,
        code,
        redirectUri,
      });
      dbStore.saveOAuthConnection({
        provider: 'linkedin',
        accountId: result.user.id,
        accountUsername: result.user.email || result.user.id,
        accountName: result.user.name,
        scopes: result.scopes,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        expiresAt: result.expiresAt,
        metadata: {
          email: result.user.email,
          picture: result.user.picture,
        },
      });
      await syncLinkedInIdentity(dbStore, { triggerType: 'oauth' });
      return sendRedirect(res, '/admin.html?oauth=linkedin&status=connected');
    }

    if (method === 'POST' && pathname === '/api/oauth/linkedin/disconnect') {
      if (!requireAdmin(req, res)) return;
      dbStore.disconnectOAuth('linkedin');
      return sendJson(res, 200, { ok: true, provider: 'linkedin', connected: false });
    }

    /* ------------------------------------------------------------------
       GitHub Webhook Endpoint
       ------------------------------------------------------------------ */
    if (method === 'POST' && pathname === '/api/webhooks/github') {
      const secret = process.env.GITHUB_WEBHOOK_SECRET;
      if (!secret) {
        return sendJson(res, 503, { error: 'GITHUB_WEBHOOK_SECRET is not configured on server' });
      }
      const rawBody = await readRawBody(req, 2 * 1024 * 1024);
      const sig = req.headers['x-hub-signature-256'];
      if (!verifyGitHubWebhookSignature(rawBody, sig, secret)) {
        return sendJson(res, 401, { error: 'Invalid webhook signature' });
      }
      const event = req.headers['x-github-event'] || 'unknown';
      if (event === 'ping') {
        return sendJson(res, 200, { ok: true, event: 'ping' });
      }
      const syncResult = await syncGitHubRepositories(dbStore, { triggerType: 'webhook' });
      return sendJson(res, 200, { ok: true, event, syncResult });
    }

    /* ------------------------------------------------------------------
       Protected Admin & Sync Routes
       ------------------------------------------------------------------ */
    if (pathname.startsWith('/api/admin/')) {
      if (!requireAdmin(req, res)) return;

      if (method === 'GET' && pathname === '/api/admin/sync/status') {
        const overview = dbStore.getSyncOverview();
        const linkedInConn = dbStore.getOAuthConnection('linkedin');
        return sendJson(res, 200, {
          ...overview,
          oauthConfigured: getOAuthConfiguredFlags(),
          hasGitHubWriteAccess: Boolean(getConfiguredWriteToken()),
          linkedinCapabilities: getLinkedInCapabilities(linkedInConn),
          syncIntervalMinutes: Number(process.env.SYNC_INTERVAL_MINUTES || 30),
        });
      }

      if (method === 'POST' && pathname === '/api/admin/sync/github') {
        const result = await syncGitHubRepositories(dbStore, { triggerType: 'manual' });
        return sendJson(res, result.ok ? 200 : 502, result);
      }

      if (method === 'POST' && pathname === '/api/admin/sync/linkedin') {
        const result = await syncLinkedInIdentity(dbStore, { triggerType: 'manual' });
        return sendJson(res, 200, result);
      }

      // Two-Way GitHub Repository Operations
      if (method === 'POST' && pathname === '/api/admin/github/repos') {
        const body = await readJsonBody(req);
        if (body.confirmCreate !== true) {
          return sendJson(res, 400, { error: 'Explicit creation confirmation is required' });
        }
        const token = getConfiguredWriteToken();
        if (!token) {
          return sendJson(res, 400, {
            error: 'Connect GitHub via OAuth or configure GITHUB_TOKEN in .env before creating repositories',
          });
        }
        const repo = await createGitHubRepository(token, body);
        await syncGitHubRepositories(dbStore, { triggerType: 'manual' });
        return sendJson(res, 201, { ok: true, repository: repo });
      }

      const ghRepoMatch = /^\/api\/admin\/github\/repos\/([^/]+)\/([^/]+)$/.exec(pathname);
      if (method === 'PATCH' && ghRepoMatch) {
        const body = await readJsonBody(req);
        if (body.confirmUpdate !== true) {
          return sendJson(res, 400, { error: 'Explicit update confirmation is required' });
        }
        const token = getConfiguredWriteToken();
        if (!token) {
          return sendJson(res, 400, { error: 'GitHub authentication token is required' });
        }
        const updated = await updateGitHubRepository(token, {
          owner: decodeURIComponent(ghRepoMatch[1]),
          repo: decodeURIComponent(ghRepoMatch[2]),
          description: body.description,
          homepage: body.homepage,
          topics: body.topics,
        });
        await syncGitHubRepositories(dbStore, { triggerType: 'manual' });
        return sendJson(res, 200, { ok: true, repository: updated });
      }

      const ghUploadMatch = /^\/api\/admin\/github\/repos\/([^/]+)\/([^/]+)\/upload$/.exec(pathname);
      if (method === 'POST' && ghUploadMatch) {
        const token = getConfiguredWriteToken();
        if (!token) {
          return sendJson(res, 400, { error: 'GitHub authentication token is required' });
        }
        const owner = decodeURIComponent(ghUploadMatch[1]);
        const repo = decodeURIComponent(ghUploadMatch[2]);
        const contentType = req.headers['content-type'] || '';

        let filePath;
        let contentBase64;
        let commitMessage;
        let branch;
        let confirmOverwrite = false;

        if (contentType.includes('multipart/form-data')) {
          const raw = await readRawBody(req);
          const { fields, files } = parseMultipart(raw, contentType);
          const file = files[0];
          if (!file) {
            return sendJson(res, 400, { error: 'No file selected for upload' });
          }
          filePath = (fields.filePath || file.originalName).trim();
          contentBase64 = file.data.toString('base64');
          commitMessage = fields.commitMessage || `Upload ${filePath}`;
          branch = fields.branch || undefined;
          confirmOverwrite = fields.confirmOverwrite === 'true';
        } else {
          const body = await readJsonBody(req);
          filePath = body.filePath;
          contentBase64 =
            body.contentBase64 ||
            Buffer.from(String(body.content || ''), 'utf8').toString('base64');
          commitMessage = body.commitMessage;
          branch = body.branch;
          confirmOverwrite = body.confirmOverwrite === true;
        }

        try {
          const uploadRes = await uploadFileToGitHubRepo(token, {
            owner,
            repo,
            filePath,
            contentBase64,
            commitMessage,
            branch,
            confirmOverwrite,
          });
          return sendJson(res, 200, { ok: true, commit: uploadRes.commit, content: uploadRes.content });
        } catch (err) {
          if (err.code === 'OVERWRITE_CONFIRM_REQUIRED') {
            return sendJson(res, 409, {
              error: err.message,
              requiresOverwriteConfirmation: true,
              existingSha: err.existingSha,
            });
          }
          return sendJson(res, 400, { error: err.message });
        }
      }

      const ghHookMatch = /^\/api\/admin\/github\/repos\/([^/]+)\/([^/]+)\/webhook$/.exec(pathname);
      if (method === 'POST' && ghHookMatch) {
        const token = getConfiguredWriteToken();
        if (!token) {
          return sendJson(res, 400, { error: 'GitHub authentication token is required' });
        }
        const baseUrl = process.env.PUBLIC_BASE_URL;
        if (!baseUrl) {
          return sendJson(res, 400, {
            error: 'Set PUBLIC_BASE_URL in .env to a public HTTPS URL before registering webhooks',
          });
        }
        const hookRes = await registerRepoWebhook(token, {
          owner: decodeURIComponent(ghHookMatch[1]),
          repo: decodeURIComponent(ghHookMatch[2]),
          webhookUrl: `${baseUrl.replace(/\/+$/, '')}/api/webhooks/github`,
          secret: process.env.GITHUB_WEBHOOK_SECRET || '',
        });
        return sendJson(res, 200, { ok: true, ...hookRes });
      }

      // LinkedIn Share Endpoint
      if (method === 'POST' && pathname === '/api/admin/linkedin/share') {
        const body = await readJsonBody(req);
        if (!body.text || !String(body.text).trim()) {
          return sendJson(res, 400, { error: 'Post text is required' });
        }
        try {
          const shareRes = await publishLinkedInPost(dbStore, {
            text: body.text,
            shareUrl: body.shareUrl || '',
            title: body.title || '',
          });
          return sendJson(res, 200, shareRes);
        } catch (err) {
          return sendJson(res, 400, {
            error: err.message,
            fallbackShareUrl: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
              body.shareUrl || 'https://mubinjahagirdar.github.io/Mubin-portfolio./'
            )}`,
          });
        }
      }

      // Profile Update
      if (method === 'PUT' && pathname === '/api/admin/profile') {
        const body = await readJsonBody(req);
        const updated = dbStore.updateProfile(body);
        return sendJson(res, 200, { ok: true, profile: updated });
      }

      // Projects CRUD
      if (method === 'POST' && pathname === '/api/admin/projects') {
        const body = await readJsonBody(req);
        if (!body.name || !String(body.name).trim()) {
          return sendJson(res, 400, { error: 'Project name is required' });
        }
        const id = dbStore.upsertProject(body);
        return sendJson(res, 201, { ok: true, id });
      }

      const projIdMatch = /^\/api\/admin\/projects\/(\d+)$/.exec(pathname);
      if (projIdMatch) {
        const id = Number(projIdMatch[1]);
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          dbStore.upsertProject({ ...body, id });
          return sendJson(res, 200, { ok: true, id });
        }
        if (method === 'DELETE') {
          const body = await readJsonBody(req).catch(() => ({}));
          if (body.confirmDelete !== true) {
            return sendJson(res, 400, { error: 'Explicit delete confirmation required' });
          }
          const deleted = dbStore.deleteProject(id);
          return sendJson(res, deleted ? 200 : 404, { ok: deleted });
        }
      }

      // Certificates CRUD + Multipart PDF/Image Upload + Bulk Import
      if (method === 'POST' && pathname === '/api/admin/certificates/import') {
        const body = await readJsonBody(req);
        const rows = Array.isArray(body.items) ? body.items : [];
        let imported = 0;
        let skippedDuplicates = 0;
        for (const item of rows) {
          if (!item || !item.title) continue;
          const resCert = dbStore.upsertCertificate({
            title: String(item.title).trim(),
            issuer: String(item.issuer || '').trim(),
            date: String(item.date || item.issueDate || '').trim(),
            category: String(item.category || 'General').trim(),
            credentialId: String(item.credentialId || '').trim(),
            credentialUrl: String(item.credentialUrl || '').trim(),
            detail: String(item.detail || '').trim(),
            source: 'linkedin_import',
          });
          if (resCert.duplicate) skippedDuplicates += 1;
          else imported += 1;
        }
        dbStore.addSyncLog({
          provider: 'linkedin',
          triggerType: 'manual',
          status: 'success',
          newItems: imported,
          message: `Manual certificate import: ${imported} added, ${skippedDuplicates} duplicates skipped.`,
        });
        return sendJson(res, 200, { ok: true, imported, skippedDuplicates });
      }

      if (method === 'POST' && pathname === '/api/admin/certificates') {
        const contentType = req.headers['content-type'] || '';
        let payload;
        if (contentType.includes('multipart/form-data')) {
          const raw = await readRawBody(req);
          const { fields, files } = parseMultipart(raw, contentType);
          payload = { ...fields };
          if (files[0]) {
            const saved = saveUploadedCertFile(files[0]);
            payload.fileUrl = saved.fileUrl;
            payload.fileType = saved.fileType;
          }
        } else {
          payload = await readJsonBody(req);
        }

        if (!payload.title || !String(payload.title).trim()) {
          return sendJson(res, 400, { error: 'Certificate title is required' });
        }
        const resCert = dbStore.upsertCertificate(payload);
        if (resCert.duplicate) {
          return sendJson(res, 409, {
            error: 'Duplicate certificate detected (matching title/issuer/date or credential ID).',
            existingId: resCert.id,
          });
        }
        return sendJson(res, 201, { ok: true, id: resCert.id });
      }

      const certIdMatch = /^\/api\/admin\/certificates\/(\d+)$/.exec(pathname);
      if (certIdMatch) {
        const id = Number(certIdMatch[1]);
        if (method === 'PUT') {
          const contentType = req.headers['content-type'] || '';
          let payload;
          if (contentType.includes('multipart/form-data')) {
            const raw = await readRawBody(req);
            const { fields, files } = parseMultipart(raw, contentType);
            payload = { ...fields, id };
            if (files[0]) {
              const saved = saveUploadedCertFile(files[0]);
              payload.fileUrl = saved.fileUrl;
              payload.fileType = saved.fileType;
            }
          } else {
            const body = await readJsonBody(req);
            payload = { ...body, id };
          }
          dbStore.upsertCertificate(payload);
          return sendJson(res, 200, { ok: true, id });
        }
        if (method === 'DELETE') {
          const del = dbStore.deleteCertificate(id);
          if (del.deleted && del.fileUrl && del.fileUrl.startsWith('./uploads/certificates/')) {
            const fp = path.join(ROOT_DIR, del.fileUrl.replace(/^\.\//, ''));
            if (fs.existsSync(fp)) fs.unlinkSync(fp);
          }
          return sendJson(res, del.deleted ? 200 : 404, { ok: del.deleted });
        }
      }

      // Achievements CRUD
      if (method === 'POST' && pathname === '/api/admin/achievements') {
        const body = await readJsonBody(req);
        if (!body.title) return sendJson(res, 400, { error: 'Achievement title is required' });
        const id = dbStore.upsertAchievement(body);
        return sendJson(res, 201, { ok: true, id });
      }
      const achIdMatch = /^\/api\/admin\/achievements\/(\d+)$/.exec(pathname);
      if (achIdMatch) {
        const id = Number(achIdMatch[1]);
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          dbStore.upsertAchievement({ ...body, id });
          return sendJson(res, 200, { ok: true, id });
        }
        if (method === 'DELETE') {
          return sendJson(res, 200, { ok: dbStore.deleteAchievement(id) });
        }
      }

      // Skills CRUD
      if (method === 'POST' && pathname === '/api/admin/skills') {
        const body = await readJsonBody(req);
        if (!body.category) return sendJson(res, 400, { error: 'Skill category is required' });
        const id = dbStore.upsertSkill(body);
        return sendJson(res, 201, { ok: true, id });
      }
      const skillIdMatch = /^\/api\/admin\/skills\/(\d+)$/.exec(pathname);
      if (skillIdMatch) {
        const id = Number(skillIdMatch[1]);
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          dbStore.upsertSkill({ ...body, id });
          return sendJson(res, 200, { ok: true, id });
        }
        if (method === 'DELETE') {
          return sendJson(res, 200, { ok: dbStore.deleteSkill(id) });
        }
      }

      // Education Update
      if (method === 'PUT' && pathname === '/api/admin/education') {
        const body = await readJsonBody(req);
        const id = dbStore.updateEducation(body);
        return sendJson(res, 200, { ok: true, id });
      }

      // Experience CRUD
      if (method === 'POST' && pathname === '/api/admin/experience') {
        const body = await readJsonBody(req);
        if (!body.role && !body.title) {
          return sendJson(res, 400, { error: 'Role or title is required' });
        }
        const id = dbStore.upsertExperience(body);
        return sendJson(res, 201, { ok: true, id });
      }
      const expIdMatch = /^\/api\/admin\/experience\/(\d+)$/.exec(pathname);
      if (expIdMatch) {
        const id = Number(expIdMatch[1]);
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          dbStore.upsertExperience({ ...body, id });
          return sendJson(res, 200, { ok: true, id });
        }
        if (method === 'DELETE') {
          return sendJson(res, 200, { ok: dbStore.deleteExperience(id) });
        }
      }

      // Export static JSON snapshot for optional GitHub Pages push
      if (method === 'GET' && pathname === '/api/admin/export-static') {
        const payload = dbStore.buildPortfolioPayload();
        return sendJson(res, 200, payload, {
          'Content-Disposition': 'attachment; filename="portfolio.json"',
        });
      }

      return sendJson(res, 404, { error: 'Admin endpoint not found' });
    }

    /* ------------------------------------------------------------------
       Static File Serving (with protection against server/secret paths)
       ------------------------------------------------------------------ */
    if (method !== 'GET' && method !== 'HEAD') {
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    let relPath = pathname === '/' ? '/index.html' : pathname;
    if (BLOCKED_STATIC_PREFIXES.some((prefix) => relPath.toLowerCase().startsWith(prefix))) {
      res.writeHead(403);
      return res.end('Forbidden');
    }

    const resolvedPath = path.resolve(ROOT_DIR, '.' + relPath);
    if (!resolvedPath.startsWith(ROOT_DIR)) {
      res.writeHead(403);
      return res.end('Forbidden');
    }

    if (!fs.existsSync(resolvedPath) || fs.statSync(resolvedPath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }

    const ext = path.extname(resolvedPath).toLowerCase();
    const headers = {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
    };
    if (parsedUrl.searchParams.get('download') === '1') {
      const safeName = path.basename(resolvedPath).replace(/["\r\n]/g, '');
      headers['Content-Disposition'] = `attachment; filename="${safeName}"`;
    }
    res.writeHead(200, headers);

    if (method === 'HEAD') return res.end();
    fs.createReadStream(resolvedPath).pipe(res);
  } catch (err) {
    console.error(`[Server Error] ${method} ${pathname}:`, err);
    if (!res.headersSent) {
      sendJson(res, 500, { error: err.message || 'Internal server error' });
    }
  }
}

const server = http.createServer(handleRequest);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Portfolio server running at http://localhost:${PORT}`);
  console.log(`SQLite database: ${path.join(dbStore.dataDir, 'portfolio.db')}`);

  // Run an initial GitHub sync on boot if no GitHub sync has been recorded yet
  const overview = dbStore.getSyncOverview();
  if (!overview.logs.some((l) => l.provider === 'github')) {
    syncGitHubRepositories(dbStore, { triggerType: 'scheduled' }).then((r) => {
      if (r.ok) console.log(`[Initial GitHub Sync] ${r.message}`);
      else console.warn(`[Initial GitHub Sync] ${r.error}`);
    });
  }

  // Background scheduled fallback sync
  const intervalMins = Math.max(5, Number(process.env.SYNC_INTERVAL_MINUTES || 30));
  const timer = setInterval(() => {
    syncGitHubRepositories(dbStore, { triggerType: 'scheduled' }).catch((e) => {
      console.error('[Scheduled GitHub Sync Error]', e.message);
    });
  }, intervalMins * 60 * 1000);
  timer.unref();
});
