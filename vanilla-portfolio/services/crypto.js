/* ==========================================================================
   Security & Crypto Helpers (AES-256-GCM Token Encryption, HMAC Sessions)
   ========================================================================== */

'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

let cachedKey = null;

function getEncryptionKey(dataDir) {
  if (cachedKey) return cachedKey;

  const envSecret = process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim();
  if (envSecret && envSecret.length >= 16) {
    cachedKey = crypto.createHash('sha256').update(envSecret).digest();
    return cachedKey;
  }

  fs.mkdirSync(dataDir, { recursive: true });
  const keyFile = path.join(dataDir, '.local_secret');
  let rawSecret;
  if (fs.existsSync(keyFile)) {
    rawSecret = fs.readFileSync(keyFile, 'utf8').trim();
  } else {
    rawSecret = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(keyFile, rawSecret, { mode: 0o600 });
  }
  cachedKey = crypto.createHash('sha256').update(rawSecret).digest();
  return cachedKey;
}

function encryptSecret(plaintext, dataDir) {
  if (!plaintext) return null;
  const key = getEncryptionKey(dataDir);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${tag.toString('base64')}.${encrypted.toString('base64')}`;
}

function decryptSecret(payload, dataDir) {
  if (!payload || typeof payload !== 'string') return null;
  const parts = payload.split('.');
  if (parts.length !== 3) return null;
  try {
    const key = getEncryptionKey(dataDir);
    const iv = Buffer.from(parts[0], 'base64');
    const tag = Buffer.from(parts[1], 'base64');
    const data = Buffer.from(parts[2], 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyGitHubWebhookSignature(rawBodyBuffer, signatureHeader, secret) {
  if (!secret || !signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }
  const expected =
    'sha256=' + crypto.createHmac('sha256', secret).update(rawBodyBuffer).digest('hex');
  return safeEqual(signatureHeader, expected);
}

module.exports = {
  encryptSecret,
  decryptSecret,
  hashToken,
  randomToken,
  safeEqual,
  verifyGitHubWebhookSignature,
};
