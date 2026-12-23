#!/usr/bin/env node
/**
 * Stage the files GitHub Pages serves: `node tools/stage-site.mjs [folder]` (default `_site`).
 *
 * The public game is index.html, and it ends at the overlook. The unreleased Drowned Reach goes out
 * beside it on a page nothing links to (PLAYTEST_PAGE), so that it can be tried on a real phone. That
 * page is the same index.html with the playtest's entry point loaded first (tools/previewReach.js),
 * keeping its save apart from the public game's (src/systems/playtestSlot.js).
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { documentHtml } from './browser/mockups/four-bells/standalone.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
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
  const out = resolve(process.argv[2] ?? '_site');
  stage(out);
  console.log(`Staged ${out}`);
}
