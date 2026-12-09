/* ==========================================================================
   Multipart Form-Data Parser (Zero external dependencies, safe file checks)
   ========================================================================== */

'use strict';

const path = require('node:path');

const MAX_MULTIPART_BYTES = 12 * 1024 * 1024; // 12 MB total request limit

function readRawBody(req, maxBytes = MAX_MULTIPART_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        req.destroy();
        reject(new Error('Request payload exceeds maximum allowed size'));
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function parseMultipart(buffer, contentType) {
  const boundaryMatch = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType || '');
  if (!boundaryMatch) {
    throw new Error('Missing multipart boundary');
  }
  const boundary = boundaryMatch[1] || boundaryMatch[2];
  const delim = Buffer.from(`--${boundary}`);

  const fields = {};
  const files = [];

  let pos = buffer.indexOf(delim);
  if (pos === -1) return { fields, files };

  while (pos !== -1) {
    const start = pos + delim.length;
    if (buffer.slice(start, start + 2).equals(Buffer.from('--'))) {
      break; // Closing boundary
    }

    // Skip CRLF after boundary
    const partStart = buffer.slice(start, start + 2).equals(Buffer.from('\r\n'))
      ? start + 2
      : start;

    const nextDelim = buffer.indexOf(delim, partStart);
    if (nextDelim === -1) break;

    const headerEnd = buffer.indexOf(Buffer.from('\r\n\r\n'), partStart);
    if (headerEnd === -1 || headerEnd > nextDelim) {
      pos = nextDelim;
      continue;
    }

    const headerText = buffer.slice(partStart, headerEnd).toString('utf8');
    // Trim trailing CRLF before next boundary
    let bodyEnd = nextDelim;
    if (buffer.slice(bodyEnd - 2, bodyEnd).equals(Buffer.from('\r\n'))) {
      bodyEnd -= 2;
    }
    const bodyBuf = buffer.slice(headerEnd + 4, bodyEnd);

    const dispMatch = /Content-Disposition:\s*form-data;([^\r\n]+)/i.exec(headerText);
    if (dispMatch) {
      const attrs = dispMatch[1];
      const nameMatch = /\bname="([^"]+)"/i.exec(attrs);
      const fileMatch = /\bfilename="([^"]*)"/i.exec(attrs);
      const typeMatch = /Content-Type:\s*([^\r\n;]+)/i.exec(headerText);

      const fieldName = nameMatch ? nameMatch[1] : '';
      if (fileMatch && fileMatch[1]) {
        files.push({
          fieldName,
          originalName: path.basename(fileMatch[1]),
          mimeType: typeMatch ? typeMatch[1].trim().toLowerCase() : 'application/octet-stream',
          data: bodyBuf,
        });
      } else if (fieldName) {
        fields[fieldName] = bodyBuf.toString('utf8');
      }
    }

    pos = nextDelim;
  }

  return { fields, files };
}

function detectAllowedCertificateFile(file) {
  if (!file || !file.data || file.data.length === 0) return null;
  const ext = path.extname(file.originalName || '').toLowerCase();
  const buf = file.data;

  // Check magic bytes so renamed unsafe files cannot pass
  const isPdf = buf.slice(0, 5).toString('ascii') === '%PDF-';
  const isPng =
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47;
  const isJpg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isWebp =
    buf.length >= 12 &&
    buf.slice(0, 4).toString('ascii') === 'RIFF' &&
    buf.slice(8, 12).toString('ascii') === 'WEBP';

  if (isPdf && (ext === '.pdf' || file.mimeType === 'application/pdf')) {
    return { ext: '.pdf', fileType: 'pdf' };
  }
  if (isPng && (ext === '.png' || file.mimeType === 'image/png')) {
    return { ext: '.png', fileType: 'image' };
  }
  if (isJpg && (ext === '.jpg' || ext === '.jpeg' || file.mimeType === 'image/jpeg')) {
    return { ext: ext === '.jpeg' ? '.jpeg' : '.jpg', fileType: 'image' };
  }
  if (isWebp && (ext === '.webp' || file.mimeType === 'image/webp')) {
    return { ext: '.webp', fileType: 'image' };
  }
  return null;
}

module.exports = {
  readRawBody,
  parseMultipart,
  detectAllowedCertificateFile,
};
