#!/usr/bin/env node
/**
 * Private phone build only. The public game is built by tools/build-site.mjs; the
 * Pages workflow puts this one beside it, in a folder named by a repository secret.
 * The regular game and the playtest have separate entry points and saves.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { documentHtml } from './browser/mockups/four-bells/standalone.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PUBLIC = join(ROOT, '_site');
export const PLAYTEST_PAGE = 'reach-playtest.html';
const ENTRY = '<script type="module" src="src/main.js"></script>';

/** The public page's HTML as the playtest's. Fails loudly if the page no longer loads the game as expected. */
export function playtestHtml(html) {
  if (html.split(ENTRY).length !== 2) throw new Error('index.html does not load src/main.js as expected');
  return html
    .replace(ENTRY, `<script type="module">import './tools/previewReach.js?orders&keep'; import './src/main.js';</script>`)
    // Neither search engines nor a shared link's card should show it.
    .replace(/^\s*<meta (?:property="og:|name="twitter:|name="description").*\n/gm, '')
    .replace('<meta charset="utf-8">', '<meta charset="utf-8">\n  <meta name="robots" content="noindex, nofollow">');
}

export function stage(out) {
  const path = relative(PUBLIC, resolve(out));
  if (!isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep)) {
    throw new Error('Keep the phone playtest outside the public _site directory');
  }
  if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} is not empty`);
  mkdirSync(join(out, 'tools'), { recursive: true });
  for (const name of ['index.html', 'favicon.svg', '.nojekyll', 'css', 'src', 'assets']) {
    cpSync(join(ROOT, name), join(out, name), { recursive: true, filter: from => !/\.blend\d*$/.test(from) });
  }
  cpSync(join(ROOT, 'tools/previewReach.js'), join(out, 'tools/previewReach.js'));
  writeFileSync(join(out, 'tools/crew-orders.html'), documentHtml(true));
  writeFileSync(join(out, PLAYTEST_PAGE), playtestHtml(readFileSync(join(ROOT, 'index.html'), 'utf8')));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = resolve(process.argv[2] ?? join(ROOT, '_playtest'));
  stage(out);
  console.log(`Private phone playtest in ${out} — ${PLAYTEST_PAGE}`);
}
