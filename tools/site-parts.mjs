/** What tools/build-site.mjs decides about the deployed page, apart from esbuild so that it can be tested. */
import { createHash } from 'node:crypto';

const LINK = /[ \t]*<link rel="stylesheet" href="(css\/[^"]+)">\r?\n/g;
const ENTRY = '<script type="module" src="src/main.js"></script>';

/** The stylesheets index.html asks for, in its order. */
export const stylesheetsOf = (html) => [...html.matchAll(LINK)].map((m) => m[1]);

const stamp = (text) => createHash('sha256').update(text).digest('hex').slice(0, 10);

/**
 * index.html as deployed: one stylesheet in the first one's place, and each file asked for by what is in it. The host
 * lets a browser keep a file for ten minutes without asking, so just after a deploy the new page could be given the
 * last one's code; under a name of its own it can't be.
 * @param {string} html index.html
 * @param {{ css: string, js: string }} built the joined stylesheet and the bundle
 */
export function siteHtml(html, { css, js }) {
  if (html.split(ENTRY).length !== 2) throw new Error('index.html does not load src/main.js as expected');
  let first = true;
  return html
    .replace(LINK, () => { const l = first ? `  <link rel="stylesheet" href="css/everwake.css?v=${stamp(css)}">\n` : ''; first = false; return l; })
    .replace(ENTRY, `<script type="module" src="src/main.js?v=${stamp(js)}"></script>`);
}

/** Art only the Drowned Reach draws: it is in the playtest's own copy, and is not put on the public site. */
const REACH_ART = ['assets/ui/reach/', 'assets/models/lantern-skiff'];

/**
 * Does the file at `path` (from the repository's root, with `/`) belong on the public site? Not a model's source, nor the
 * Reach's art, unless the public game's own code or styles (`shipped`) have come to ask for it.
 */
export function isPublicAsset(path, shipped) {
  if (/\.blend\d*$/.test(path)) return false;
  const art = REACH_ART.find((p) => path.startsWith(p));
  return !art || shipped.includes(art.slice('assets/'.length));
}
