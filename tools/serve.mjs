#!/usr/bin/env node
/**
 * Minimal zero-dependency static file server for local development.
 * ES modules cannot load from file:// URLs, so the game must be served over HTTP.
 *
 * Usage: node tools/serve.mjs [port]   (default 8080, or $PORT)
 *
 * EVERWAKE_SITE=folder serves that folder instead: a built site (build-site.mjs).
 *
 * /tools/ lists every page under tools/ (benches, galleries, mockups): see pages.mjs.
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findPages, pagesHtml } from './pages.mjs';

const ROOT = resolve(process.env.EVERWAKE_SITE || fileURLToPath(new URL('..', import.meta.url)));
const PORT = Number(process.argv[2] || process.env.PORT || 8080);

export const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.mp3': 'audio/mpeg',
  '.glb': 'model/gltf-binary',
  '.gz': 'application/gzip',
};

/** Resolve a URL path to a file inside ROOT, or null if it escapes ROOT. */
export function resolveRequestPath(root, urlPath) {
  const decoded = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
  const relative = normalize(decoded).replace(/^([/\\])+/, '');
  const full = resolve(join(root, relative));
  if (full !== root && !full.startsWith(root + sep)) return null;
  return full;
}

/** A `Range: bytes=a-b` header as inclusive byte positions within `size`, or null (none, or not one we serve). */
export function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!m || (m[1] === '' && m[2] === '') || size === 0) return null;
  const start = m[1] === '' ? Math.max(0, size - Number(m[2])) : Number(m[1]);
  const end = m[1] === '' || m[2] === '' ? size - 1 : Math.min(size - 1, Number(m[2]));
  return start <= end && start < size ? { start, end } : null;
}

async function handle(req, res) {
  let filePath;
  try {
    filePath = resolveRequestPath(ROOT, req.url || '/');
  } catch {
    filePath = null;
  }
  if (!filePath) {
    res.writeHead(400).end('Bad request');
    return;
  }

  // The list of tool pages, made from what is on disk.
  if (filePath === join(ROOT, 'tools') || filePath === join(ROOT, 'tools', 'index.html')) {
    try {
      const body = pagesHtml(await findPages(ROOT));
      res.writeHead(200, { 'Content-Type': MIME_TYPES['.html'], 'Cache-Control': 'no-store' }).end(body);
    } catch (err) {
      console.error(err);
      res.writeHead(500, { 'Content-Type': 'text/plain' }).end('Server error');
    }
    return;
  }

  try {
    let info = await stat(filePath);
    if (info.isDirectory()) {
      filePath = join(filePath, 'index.html');
      info = await stat(filePath);
    }
    const body = await readFile(filePath);
    const headers = {
      'Content-Type': MIME_TYPES[extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
      'Accept-Ranges': 'bytes',
    };
    // Part of a file (Safari will not play audio from a server that cannot send parts).
    const range = parseRange(req.headers.range, body.length);
    if (range) {
      res.writeHead(206, { ...headers, 'Content-Range': `bytes ${range.start}-${range.end}/${body.length}`, 'Content-Length': range.end - range.start + 1 });
      res.end(body.subarray(range.start, range.end + 1));
      return;
    }
    res.writeHead(200, { ...headers, 'Content-Length': body.length });
    res.end(body);
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') {
      res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
    } else {
      console.error(err);
      res.writeHead(500, { 'Content-Type': 'text/plain' }).end('Server error');
    }
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  createServer(handle).listen(PORT, () => {
    console.log(`Everwake dev server: http://localhost:${PORT}/`);
    console.log(`Tools and mockups:   http://localhost:${PORT}/tools/`);
  });
}
