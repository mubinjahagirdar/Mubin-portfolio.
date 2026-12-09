/* ==========================================================================
   LinkedIn OAuth 2.0 (OpenID Connect) + Official Share Integration
   Respects LinkedIn API restrictions — zero scraping, honest capability reporting
   ========================================================================== */

'use strict';

function getLinkedInCapabilities(connection) {
  const scopes = String((connection && connection.scopes) || '').split(/\s+/).filter(Boolean);
  const hasShareScope = scopes.includes('w_member_social');

  return {
    supportedViaOfficialApi: [
      {
        feature: 'OAuth Identity (Name, Email, Profile Picture)',
        scope: 'openid profile email',
        active: Boolean(connection && connection.connected),
      },
      {
        feature: 'Publish Portfolio Share Posts to LinkedIn Feed',
        scope: 'w_member_social',
        active: Boolean(connection && connection.connected && hasShareScope),
      },
    ],
    restrictedByLinkedInPlatform: [
      'Automatic read/import of Certifications, Education, Experience, and Skills (restricted to closed LinkedIn Partner programs)',
      'Direct creation or editing of Certifications on your LinkedIn profile (no public write API exists)',
    ],
    recommendedWorkflows: [
      'Use official LinkedIn OAuth to verify identity and sync basic profile info.',
      'Upload Certificate PDFs/Images or import LinkedIn certificate JSON/CSV in the Admin Dashboard.',
      'Use "Share on LinkedIn" to publish an official post (or open the pre-filled LinkedIn Share dialog) without claiming profile writes.',
    ],
  };
}

function getLinkedInAuthUrl({ clientId, redirectUri, state, scopes }) {
  const scopeStr = scopes || process.env.LINKEDIN_SCOPES || 'openid profile email';
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: scopeStr,
    state,
  });
  return `https://www.linkedin.com/oauth/v2/authorization?${params.toString()}`;
}

async function exchangeLinkedInCode({ clientId, clientSecret, code, redirectUri }) {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
  });

  const tokenRes = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const tokenData = await tokenRes.json();
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(tokenData.error_description || tokenData.error || 'LinkedIn OAuth failed');
  }

  const user = await fetchLinkedInUserInfo(tokenData.access_token);
  const expiresAt = tokenData.expires_in
    ? new Date(Date.now() + Number(tokenData.expires_in) * 1000).toISOString()
    : null;

  return {
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token || null,
    scopes: tokenData.scope || process.env.LINKEDIN_SCOPES || 'openid profile email',
    expiresAt,
    user,
  };
}

async function fetchLinkedInUserInfo(accessToken) {
  const res = await fetch('https://api.linkedin.com/v2/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || `LinkedIn userinfo HTTP ${res.status}`);
  }
  return {
    id: data.sub,
    name: data.name || `${data.given_name || ''} ${data.family_name || ''}`.trim(),
    email: data.email || null,
    picture: data.picture || null,
  };
}

async function syncLinkedInIdentity(dbStore, { triggerType = 'manual' } = {}) {
  const conn = dbStore.getOAuthConnection('linkedin');
  if (!conn || !conn.connected || !conn.accessToken) {
    const msg =
      'LinkedIn is not connected via OAuth. Connect LinkedIn with official API credentials or use manual Certificate/Profile import.';
    dbStore.addSyncLog({
      provider: 'linkedin',
      triggerType,
      status: 'failed',
      message: msg,
    });
    return {
      ok: false,
      error: msg,
      capabilities: getLinkedInCapabilities(conn),
    };
  }

  try {
    const user = await fetchLinkedInUserInfo(conn.accessToken);
    dbStore.saveOAuthConnection({
      provider: 'linkedin',
      accountId: user.id,
      accountUsername: user.email || user.id,
      accountName: user.name,
      scopes: conn.scopes,
      accessToken: conn.accessToken,
      refreshToken: conn.refreshToken,
      expiresAt: conn.expiresAt,
      metadata: {
        email: user.email,
        picture: user.picture,
        lastSyncedAt: new Date().toISOString(),
      },
    });

    const msg = `Verified official LinkedIn identity for ${user.name}. Note: LinkedIn's public API does not expose Certifications/Education/Experience read endpoints — use Manual Import or PDF/Image upload below.`;
    dbStore.addSyncLog({
      provider: 'linkedin',
      triggerType,
      status: 'success',
      message: msg,
      details: { userName: user.name, email: user.email, scopes: conn.scopes },
    });

    return {
      ok: true,
      user,
      message: msg,
      capabilities: getLinkedInCapabilities(conn),
    };
  } catch (err) {
    dbStore.addSyncLog({
      provider: 'linkedin',
      triggerType,
      status: 'failed',
      message: err.message,
    });
    return { ok: false, error: err.message, capabilities: getLinkedInCapabilities(conn) };
  }
}

async function publishLinkedInPost(dbStore, { text, shareUrl, title }) {
  const conn = dbStore.getOAuthConnection('linkedin');
  if (!conn || !conn.connected || !conn.accessToken || !conn.accountId) {
    throw new Error('LinkedIn OAuth is not connected.');
  }

  const scopes = String(conn.scopes || '').split(/\s+/);
  if (!scopes.includes('w_member_social')) {
    throw new Error(
      'LinkedIn connection lacks w_member_social scope. Use the official LinkedIn Share URL fallback or add Share on LinkedIn product permissions.'
    );
  }

  const authorUrn = `urn:li:person:${conn.accountId}`;
  const payload = {
    author: authorUrn,
    lifecycleState: 'PUBLISHED',
    specificContent: {
      'com.linkedin.ugc.ShareContent': {
        shareCommentary: { text: String(text || '').trim() },
        shareMediaCategory: shareUrl ? 'ARTICLE' : 'NONE',
        ...(shareUrl
          ? {
              media: [
                {
                  status: 'READY',
                  originalUrl: shareUrl,
                  title: { text: title || 'Portfolio Credential' },
                },
              ],
            }
          : {}),
      },
    },
    visibility: {
      'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC',
    },
  };

  const res = await fetch('https://api.linkedin.com/v2/ugcPosts', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${conn.accessToken}`,
      'Content-Type': 'application/json',
      'X-Restli-Protocol-Version': '2.0.0',
    },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `LinkedIn Share API HTTP ${res.status}`);
  }

  return {
    posted: true,
    postId: data.id || res.headers.get('x-restli-id') || 'published',
    note: 'Shared as a LinkedIn feed post via official API. Certifications on your LinkedIn profile must still be added directly on LinkedIn.',
  };
}

module.exports = {
  getLinkedInCapabilities,
  getLinkedInAuthUrl,
  exchangeLinkedInCode,
  syncLinkedInIdentity,
  publishLinkedInPost,
};
