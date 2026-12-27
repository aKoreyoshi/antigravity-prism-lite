/**
 * Read-only local single-file wallpaper loopback stream server (127.0.0.1:0).
 * Security boundaries:
 * - Strictly serves ONLY the single explicitly registered local media file (no arbitrary path query).
 * - Validates extension, file-header magic bytes, file size caps, and blocks sensitive directories.
 * - Authenticated by a per-session 256-bit random token.
 * - Supports HTTP Range requests for smooth MP4/WebM playback; binds 0 ports when wallpaper is off.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

export const MAX_IMAGE_BYTES = 64 * 1024 * 1024; // 64 MiB
export const MAX_INLINE_IMAGE_DATA_URL_BYTES = 24 * 1024 * 1024; // 24 MiB inline data: URI bypasses strict Electron img-src CSP
export const MAX_VIDEO_BYTES = 2 * 1024 * 1024 * 1024; // 2 GiB

export const ALLOWED_MEDIA_EXTS = Object.freeze({
  '.jpg': Object.freeze({ mediaType: 'image', mimeType: 'image/jpeg' }),
  '.jpeg': Object.freeze({ mediaType: 'image', mimeType: 'image/jpeg' }),
  '.png': Object.freeze({ mediaType: 'image', mimeType: 'image/png' }),
  '.webp': Object.freeze({ mediaType: 'image', mimeType: 'image/webp' }),
  '.gif': Object.freeze({ mediaType: 'image', mimeType: 'image/gif' }),
  '.avif': Object.freeze({ mediaType: 'image', mimeType: 'image/avif' }),
  '.mp4': Object.freeze({ mediaType: 'video', mimeType: 'video/mp4' }),
  '.webm': Object.freeze({ mediaType: 'video', mimeType: 'video/webm' }),
});

const BLOCKED_SEGMENTS = new Set([
  '.ssh',
  '.aws',
  '.azure',
  '.kube',
  '.gnupg',
  '.gpg',
  '.docker',
  '.gemini',
  '.antigravity',
  '.claude',
  '.codex',
  '.cursor',
  'keychains',
  '1password',
  'bitwarden',
]);

const BLOCKED_SUBPATHS = [
  '/.config/gcloud',
  '/.config/gh',
  '/.config/aws',
  '/.config/antigravity',
  '/appdata/roaming/gnupg',
  '/appdata/roaming/microsoft/protect',
  '/appdata/roaming/microsoft/credentials',
  '/appdata/local/microsoft/credentials',
  '/appdata/roaming/antigravity',
  '/appdata/local/antigravity',
  '/library/keychains',
  '/library/application support/antigravity',
];

const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/;
const WIN_DEVICE_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

function verifyMagicHeader(buf, ext) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return false;
  switch (ext) {
    case '.jpg':
    case '.jpeg':
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    case '.png':
      return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    case '.gif':
      return buf.subarray(0, 6).toString('ascii') === 'GIF89a' || buf.subarray(0, 6).toString('ascii') === 'GIF87a';
    case '.webp':
      return buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
    case '.webm':
      return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
    case '.mp4':
    case '.avif': {
      const box = buf.subarray(4, 8).toString('ascii');
      if (box !== 'ftyp') return false;
      if (ext === '.avif') {
        const brand = buf.subarray(8, 12).toString('ascii');
        return brand === 'avif' || brand === 'avis' || brand === 'mif1';
      }
      return true;
    }
    default:
      return false;
  }
}

export function validateWallpaperMediaFile(rawPath) {
  const cleaned = String(rawPath ?? '').trim().replace(/^["']|["']$/g, '');
  if (!cleaned) return { ok: false, error: 'empty_path' };
  if (CONTROL_CHAR_RE.test(cleaned)) return { ok: false, error: 'invalid_characters' };

  const resolved = path.resolve(cleaned);
  let realPath;
  try {
    realPath = fs.realpathSync(resolved);
  } catch {
    return { ok: false, error: 'file_not_found' };
  }

  const normalized = realPath.replace(/\\/g, '/').toLowerCase();
  const segments = normalized.split('/').filter(Boolean);
  for (const seg of segments) {
    if (BLOCKED_SEGMENTS.has(seg)) {
      return { ok: false, error: 'blocked_sensitive_directory' };
    }
    const baseNoExt = seg.split('.')[0];
    if (WIN_DEVICE_RE.test(baseNoExt)) {
      return { ok: false, error: 'blocked_device_name' };
    }
  }
  for (const sub of BLOCKED_SUBPATHS) {
    if (normalized.includes(sub)) {
      return { ok: false, error: 'blocked_sensitive_directory' };
    }
  }

  const ext = path.extname(realPath).toLowerCase();
  const meta = ALLOWED_MEDIA_EXTS[ext];
  if (!meta) return { ok: false, error: 'unsupported_extension' };

  let stat;
  try {
    stat = fs.statSync(realPath);
  } catch {
    return { ok: false, error: 'stat_failed' };
  }
  if (!stat.isFile() || stat.size < 12) return { ok: false, error: 'not_regular_file' };

  const limit = meta.mediaType === 'video' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (stat.size > limit) return { ok: false, error: 'file_too_large' };

  const header = Buffer.alloc(16);
  let fd;
  try {
    fd = fs.openSync(realPath, 'r');
    const bytesRead = fs.readSync(fd, header, 0, 16, 0);
    if (bytesRead < 12 || !verifyMagicHeader(header.subarray(0, bytesRead), ext)) {
      return { ok: false, error: 'invalid_magic_header' };
    }
  } catch {
    return { ok: false, error: 'read_failed' };
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch {}
    }
  }

  return {
    ok: true,
    realPath,
    ext,
    mediaType: meta.mediaType,
    mimeType: meta.mimeType,
    size: stat.size,
  };
}

export class LocalWallpaperAssetServer {
  constructor() {
    this.server = null;
    this.port = 0;
    this.token = crypto.randomBytes(24).toString('hex');
    this.registered = null;
    this.cachedDataUrl = null;
    this.revision = 0;
  }

  getMediaDescriptor() {
    if (!this.registered || !this.port) return null;
    return {
      url: `http://127.0.0.1:${this.port}/wallpaper?t=${this.token}&v=${this.revision}`,
      dataUrl: this.cachedDataUrl,
      mediaType: this.registered.mediaType,
      mimeType: this.registered.mimeType,
      fileName: path.basename(this.registered.realPath),
      sourcePath: this.registered.realPath,
    };
  }

  async setMediaFile(rawPath) {
    if (!rawPath || !String(rawPath).trim()) {
      this.registered = null;
      this.cachedDataUrl = null;
      await this.stop();
      return { ok: true, descriptor: null };
    }

    const check = validateWallpaperMediaFile(rawPath);
    if (!check.ok) {
      return { ok: false, error: check.error };
    }

    this.registered = check;
    this.cachedDataUrl = null;
    if (check.mediaType === 'image' && check.size <= MAX_INLINE_IMAGE_DATA_URL_BYTES) {
      try {
        const b64 = fs.readFileSync(check.realPath).toString('base64');
        this.cachedDataUrl = `data:${check.mimeType};base64,${b64}`;
      } catch {
        this.cachedDataUrl = null;
      }
    }
    this.revision += 1;
    await this._ensureStarted();
    return { ok: true, descriptor: this.getMediaDescriptor() };
  }

  async _ensureStarted() {
    if (this.server && this.port) return;
    await new Promise((resolve, reject) => {
      const srv = http.createServer((req, res) => this._handleRequest(req, res));
      srv.on('error', reject);
      srv.listen(0, '127.0.0.1', () => {
        const addr = srv.address();
        this.server = srv;
        this.port = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });
    });
  }

  _handleRequest(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405);
      res.end();
      return;
    }

    let url;
    try {
      url = new URL(req.url || '/', 'http://127.0.0.1');
    } catch {
      res.writeHead(400);
      res.end();
      return;
    }

    if (url.pathname !== '/wallpaper' || url.searchParams.get('t') !== this.token || !this.registered) {
      res.writeHead(403);
      res.end();
      return;
    }

    const { realPath, mimeType, size } = this.registered;
    const rangeHeader = req.headers.range;

    if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader)) {
      const [startStr, endStr] = rangeHeader.replace(/^bytes=/, '').split('-');
      const start = startStr ? parseInt(startStr, 10) : 0;
      const end = endStr ? Math.min(size - 1, parseInt(endStr, 10)) : size - 1;
      if (!Number.isInteger(start) || !Number.isInteger(end) || start > end || start >= size) {
        res.writeHead(416, { 'Content-Range': `bytes */${size}` });
        res.end();
        return;
      }
      res.writeHead(206, {
        'Content-Type': mimeType,
        'Accept-Ranges': 'bytes',
        'Content-Range': `bytes ${start}-${end}/${size}`,
        'Content-Length': String(end - start + 1),
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(realPath, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Type': mimeType,
      'Accept-Ranges': 'bytes',
      'Content-Length': String(size),
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(realPath).pipe(res);
  }

  async stop() {
    if (!this.server) return;
    const srv = this.server;
    this.server = null;
    this.port = 0;
    await new Promise((resolve) => {
      try {
        srv.close(() => resolve());
      } catch {
        resolve();
      }
    });
  }
}
