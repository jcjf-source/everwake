#!/usr/bin/env node
/**
 * Minimal zero-dependency static file server for local development.
 * ES modules cannot load from file:// URLs, so the game must be served over HTTP.
 *
 * Usage: node tools/serve.mjs [port]   (default 8080, or $PORT)
 *        npm run preview:reach        (private loopback link, random port)
 *        npm run preview:combat       (open at the Salt Steps blockade)
 *        npm run preview:ships        (after the first chain, ready to specialise)
 *        npm run preview:ocean        (at sea, with a chase and a whirlpool ahead)
 *        npm run preview:islands      (at Lowtide, ready to visit The Broken Span)
 *
 * EVERWAKE_SITE=folder serves that folder instead: a built site (build-site.mjs).
 *
 * /tools/ lists every page under tools/ (benches, galleries, mockups): see pages.mjs.
 */
import { createServer } from 'node:http';
import { fork } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findPages, pagesHtml } from './pages.mjs';

const ROOT = resolve(process.env.EVERWAKE_SITE || fileURLToPath(new URL('..', import.meta.url)));
const PREVIEW = join(ROOT, 'tools', 'previewReach.js');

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

async function handle(req, res, mode = 'normal', previewOptions = '', scenario = '') {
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

  if (mode === 'preview') {
    // Only this bundled view can be framed by the playtest. Do not expose
    // the tool directory, the standalone files or a directory listing.
    if (filePath === join(ROOT, 'tools', 'crew-orders.html')) {
      if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
      try {
        const { documentHtml } = await import('./browser/mockups/four-bells/standalone.mjs');
        const body = Buffer.from(documentHtml(true));
        res.writeHead(200, { 'X-Frame-Options': 'SAMEORIGIN', 'Content-Type': MIME_TYPES['.html'],
          'Content-Length': body.length, 'Cache-Control': 'no-store' }).end(body);
      } catch (error) {
        console.error(error);
        res.writeHead(500).end('Could not load the deck.');
      }
      return;
    }
    // Serve only the game and its local entry point, never the rest of the
    // working tree. Check the resolved path, including encoded separators.
    if (![ROOT, join(ROOT, 'index.html'), join(ROOT, 'favicon.svg'), PREVIEW].includes(filePath)
        && !['assets', 'css', 'src'].some(d => filePath.startsWith(join(ROOT, d) + sep))) {
      res.writeHead(404).end();
      return;
    }
  } else if (filePath === PREVIEW) {
    res.writeHead(404).end();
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
    let body = await readFile(filePath);
    if (mode !== 'normal' && filePath === join(ROOT, 'index.html')) {
      const entry = mode === 'preview' ? 'previewReach' : 'enableReach';
      body = Buffer.from(body.toString('utf8').replace(
        '<script type="module" src="src/main.js"></script>',
        // (Not two plain imports: the Reach waits for a model, and the game would start without it. See stage-site.mjs.)
        () => scenario + `<script type="module">import './tools/${entry}.js${previewOptions}'; import('./src/main.js').catch(() => window.everwakeLoading.lost());</script>`,
      ));
    }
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

// Run the normal campaign simulator once. IPC keeps this scenario in memory
// and separate from both the player's saves and any old simulator exports.
function voyageScenario(start) {
  return new Promise((resolve, reject) => {
    const args=['everwake','--overworld',start];
    const child = fork(new URL('./sim/fleet.mjs', import.meta.url), args, {
      execArgv: [], stdio: ['ignore', 'ignore', 'inherit', 'ipc'], windowsHide: true,
    });
    let save;
    child.once('message', data => { save = data; });
    child.once('error', reject);
    child.once('close', code => {
      if (code !== 0 || !save) return reject(new Error('Could not play the route for '+start+'.'));
      const json = JSON.stringify(save).replaceAll('<', '\\u003c');
      resolve(`<script id="shipyard-save" type="application/json">${json}</script>`);
    });
  });
}

/** A different origin and unlisted path on every launch. No shared password
 * or URL flag in the game. Stop this process to retire the link. */
export async function startReachPreview({ stations = false, combat = false, ships = false, ocean = false, islands = false, teach = false } = {}) {
  const prefix = '/' + randomBytes(16).toString('hex') + '/';
  if ([stations,combat,ships,ocean,islands].filter(Boolean).length>1) throw Error('Choose one preview start.');
  const start=islands?'--islands':ocean?'--ocean':ships?'--shipyard':null;
  // The browser checks see everything from the start, with no notes over what they press. A person, or a check of
  // the notes themselves, asks to be taught (`teach`).
  const options = (stations ? '?' : combat ? '?orders&combat' : start ? '?orders&ships' : '?orders') + (teach ? '' : '&all');
  const scenario = start ? await voyageScenario(start) : '';
  const server = createServer((req, res) => {
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    if (req.headers.host !== '127.0.0.1:' + req.socket.localPort || !req.url.startsWith(prefix)) {
      res.writeHead(404).end();
      return;
    }
    req.url = '/' + req.url.slice(prefix.length);
    return handle(req, res, 'preview', options, scenario);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, url: `http://127.0.0.1:${server.address().port}${prefix}` });
    });
  });
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain && process.argv[2] === '--reach') {
  const combat = process.argv.includes('--combat');
  const ships = process.argv.includes('--ships');
  const ocean = process.argv.includes('--ocean');
  const islands = process.argv.includes('--islands');
  const { url } = await startReachPreview({ combat, ships, ocean, islands, teach: true });
  const start = islands ? 'Lowtide · Go ashore and follow the road to The Broken Span' : ocean ? 'Widow’s Knot · Choose Waterline to see the chase' :
    ships ? 'Lantern Skiff · Open the dock and choose Ship roles' : combat ? 'Salt Steps · Ash Corsair' : 'Lantern Isle';
  console.log(`${start} · Open on this computer\n${url}\nProgress stays in this tab. Press Ctrl+C to stop the preview.`);
} else if (isMain) {
  const port = Number(process.argv[2] || process.env.PORT || 8080);
  const test = process.argv[3] === '--test-reach';
  const server = createServer((req, res) => handle(req, res, test ? 'test' : 'normal'));
  server.listen(port, test ? '127.0.0.1' : undefined, () => {
    console.log(`Everwake dev server: http://localhost:${port}/`);
    console.log(`Tools and mockups:   http://localhost:${port}/tools/`);
  });
}
