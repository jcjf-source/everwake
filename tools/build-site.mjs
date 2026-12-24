#!/usr/bin/env node
/**
 * The site as it is deployed (.github/workflows/pages.yml): the game's 300-odd
 * modules in one file and its stylesheets in another, so a visit asks the host
 * for far fewer files. Working on the game needs none of this: `npm start`
 * serves the source as it is.
 *
 *   npm ci --ignore-scripts && npm run build [folder]    (default _site)
 *
 *  - `src/main.js` keeps its name and place, so index.html and every path to
 *    `assets/` stand. Names are kept too (only spaces and comments go), so an
 *    error a player sends still reads; a source map lies beside it.
 *  - The page asks for the script and the stylesheet by what is in them (`?v=`), and the Reach's art stays behind (site-parts.mjs).
 *  - A module finds its art and sound from its own address (`import.meta.url`), and keeps it in the one file.
 *  - What it shares with the Reach playtest's build (stage-site.mjs) is in site-parts.mjs.
 *  - The worker (render/landmarkWorker.js) is a page of its own: a file of its own.
 */
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, transform } from 'esbuild';
import { siteAsks } from './site-asks.mjs';
import { BUNDLE, copySounds, isPublicAsset, isleIn, onlyOutput, ownAddress, privateAmong, siteHtml, squeezeStyles, stylesheetsOf } from './site-parts.mjs';

const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)));
const OUT = resolve(process.argv[2] ?? join(REPO, '_site'));
const ENTRIES = ['src/main.js', 'src/render/landmarkWorker.js'];

// The folder is emptied first: only ever one this made, or a new one.
const held = await readdir(OUT).catch(() => []);
if (held.length && !(held.includes('.nojekyll') && !held.includes('.git') && !held.includes('package.json'))) {
  throw new Error(`${OUT} holds something other than a built site`);
}
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
await cp(join(REPO, '.nojekyll'), join(OUT, '.nojekyll'));

const asked = siteAsks(transform);
for (const entry of ENTRIES) {
  const asks = asked.bundle();
  const { metafile } = await build({
    ...BUNDLE, absWorkingDir: REPO, entryPoints: [entry], outfile: join(OUT, entry), plugins: [ownAddress(REPO, dirname(entry), { read: asks.read })],
  });
  onlyOutput(metafile);
  asks.made(await readFile(join(OUT, entry), 'utf8'));
  // A transitive import would ship the private generator even without a standalone file.
  const privateFiles = privateAmong(Object.keys(metafile.inputs));
  if (privateFiles.length) throw new Error('Private preview code in public bundle: ' + privateFiles.join(', '));
  const [size] = Object.entries(metafile.outputs).filter(([f]) => f.endsWith('.js')).map(([, o]) => o.bytes);
  console.log(`${entry}: ${Object.keys(metafile.inputs).length} modules, ${(size / 1024).toFixed(0)} KB`);
}

// The stylesheets, in index.html's order, in the folder they were in (their paths to fonts and art stand).
const html = await readFile(join(REPO, 'index.html'), 'utf8');
const sheets = stylesheetsOf(html);
if (!sheets.length) throw new Error('index.html has no stylesheets to join');
const privateSheets = privateAmong(sheets);
if (privateSheets.length) throw new Error('Private stylesheets in the public page: ' + privateSheets.join(', '));
const css = await squeezeStyles(REPO, sheets, transform);
await mkdir(join(OUT, 'css'), { recursive: true });
await writeFile(join(OUT, 'css/everwake.css'), css.join(''));
console.log(`css/everwake.css: ${sheets.length} stylesheets, ${(css.join('').length / 1024).toFixed(0)} KB`);
const shipped = { css: css.join(''), js: await readFile(join(OUT, 'src/main.js'), 'utf8') };
await writeFile(join(OUT, 'index.html'), siteHtml(html, shipped));
// All that can ask for a file: the page, its styles, its code and the worker's.
const asks = html + shipped.css + (await Promise.all(ENTRIES.map((e) => readFile(join(OUT, e), 'utf8')))).join('');

const isle = isleIn(asks);
if (isle.length) throw new Error('Lantern Isle in 3D is in the public game: ' + isle.join(', '));

// Everything else as it is: the art (not the Reach's), and the sounds that lie in src/.
await cp(join(REPO, 'favicon.svg'), join(OUT, 'favicon.svg'));
await cp(join(REPO, 'assets'), join(OUT, 'assets'), { recursive: true, filter: (f) => isPublicAsset(relative(REPO, f).split(sep).join('/'), asks) });
await copySounds(REPO, OUT);
console.log(`wrote ${OUT}: every one of ${await asked.check(OUT)} addresses in its code, styles and page is of a file in it`);
