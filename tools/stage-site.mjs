#!/usr/bin/env node
/**
 * Private phone build only. The public game is built by tools/build-site.mjs; the
 * Pages workflow puts this one beside it, in a folder named by a repository secret.
 * The regular game and the playtest have separate entry points and saves.
 *
 *   npm ci --ignore-scripts && npm run build:playtest [-- folder]    (default _playtest)
 *
 *  - The page, the sea battle's frame and the landmarks' worker are a script each. No splitting: the game asks for its
 *    parts by so many `import()`s that it would come in some 300 pieces.
 *  - Every script, stylesheet and the frame has a name made from what is in it, and only the page (index.html on the
 *    site) keeps its own. So a page still open when the site is updated asks for files that have gone and never for
 *    newer ones: it is loaded again (index.html `lost`), says so (ui/crewOrders.js), or does without (the worker).
 *  - Lantern Isle's art (assets/harbour) has such names too: the model and the code that draws it belong together. An old
 *    page finds its model gone, and keeps the ordinary dock (render/isle/controller.js).
 *  - All addresses are relative: the folder can lie at any depth and have any name.
 */
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { documentHtml } from './browser/mockups/four-bells/standalone.mjs';
import { siteAsks } from './site-asks.mjs';
import { BUNDLE, bundledHtml, copySounds, onlyOutput, ownAddress, squeezeStyles, stamp, stampedName, stylesheetsOf, unstamped } from './site-parts.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PUBLIC = join(ROOT, '_site');
export const PLAYTEST_PAGE = 'reach-playtest.html';
// The game starts only once the Reach is there. It waits for her ship's model (render/skiffModel.js), and two plain
// imports would not wait for one another: on a slow connection the public game would start, on the public save.
// (The options are part of the module's address, which the bundle keeps: site-parts.mjs `ownAddress`.)
const ENTRY = `import './tools/previewReach.js?orders&keep'; await import('./src/main.js');`;
const SHIP = 'assets/models/lantern-skiff.glb.gz';
/** The folder of art that is given stamped names. */
const STAMPED = 'assets/harbour/';

// The page's own script asks again for a stylesheet that didn't come. After the last try, load the page again:
// it may be older than the site it is on.
const LOST_STYLES = `<script>
    document.addEventListener('error', function (e) {
      if (e.target.tagName === 'LINK' && e.target.rel === 'stylesheet' && Number(e.target.dataset.tries) === 3 && window.everwakeLoading) window.everwakeLoading.lost();
    }, true);
  </script>`;

/**
 * The public page's HTML as the playtest's, asking for the files given. Fails loudly if the page no longer loads the game as expected.
 * @param {string} html index.html
 * @param {{ css: string, js: string, reach: string }} files addresses from the page: its stylesheet and script, and the
 *   stylesheet that the script adds as it starts (ui/helm.js), asked for early, as is the ship's model, which the start waits for
 */
export function playtestHtml(html, { css, js, reach }) {
  return bundledHtml(html, { css, js })
    // Neither search engines nor a shared link's card should show it.
    .replace(/^\s*<meta (?:property="og:|name="twitter:|name="description").*\n/gm, '')
    .replace('<meta charset="utf-8">', '<meta charset="utf-8">\n  <meta name="robots" content="noindex, nofollow">')
    .replace('</head>', () => `  <link rel="preload" href="${reach}" as="style">\n  <link rel="preload" href="${SHIP}" as="fetch" crossorigin>\n  ${LOST_STYLES}\n</head>`);
}

export async function stage(out) {
  const path = relative(PUBLIC, resolve(out));
  if (!isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep)) {
    throw new Error('Keep the phone playtest outside the public _site directory');
  }
  if ((await readdir(out).catch(() => [])).length) throw new Error(`${out} is not empty`);
  const { build, transform } = await import('esbuild'); // (only here: the tests run without it)
  const asked = siteAsks(transform);
  // By module: what it asks for by name, and the name that has been given. Whatever isn't here is found by `asked`.
  const renamed = {};
  const art = {};
  for (const name of await readdir(join(ROOT, STAMPED))) {
    if (!/\.blend\d*$/.test(name)) art[STAMPED + name] = STAMPED + stampedName(name, await readFile(join(ROOT, STAMPED, name)));
  }

  /**
   * One bundle, in the folder and by the name given, with what is in it added to the name. `page` is the folder of the page it is for.
   * Returns its address from the site's root.
   */
  async function bundle(name, input, page = '') {
    const asks = asked.bundle(page);
    // (Written from here: the name is made from the source map too, which would hold the way from `out` to the sources.)
    const { metafile, outputFiles } = await build({
      ...BUNDLE, absWorkingDir: ROOT, outdir: ROOT, write: false, entryNames: `${name}-[hash]`,
      plugins: [ownAddress(ROOT, dirname(name), { renamed, art, read: asks.read })],
      ...input,
    });
    const file = onlyOutput(metafile);
    const made = outputFiles.find((f) => !f.path.endsWith('.map')).text;
    asks.made(made);
    const old = unstamped(made, art);
    if (old.length) throw new Error(`${file} asks for ${old.join(', ')}: write the file's whole name out where its address is made (tools/site-parts.mjs stampArt)`);
    for (const { path, contents } of outputFiles) {
      const to = join(out, relative(ROOT, path));
      await mkdir(dirname(to), { recursive: true });
      await writeFile(to, contents);
    }
    console.log(`${file}: ${Object.keys(metafile.inputs).length} modules, ${(metafile.outputs[file].bytes / 1024).toFixed(0)} KB`);
    return file;
  }
  async function write(folder, name, ext, text) {
    const file = `${folder}/${name}-${stamp(text)}.${ext}`;
    await mkdir(join(out, folder), { recursive: true });
    await writeFile(join(out, file), text);
    return file;
  }

  // What the page asks for by name comes before it, so that it can be told the names.
  const html = await readFile(join(ROOT, 'index.html'), 'utf8');
  const worker = await bundle('src/render/landmarkWorker', { entryPoints: ['src/render/landmarkWorker.js'] });
  renamed['src/render/landmarkStore.js'] = { './landmarkWorker.js': `./${basename(worker)}` }; // (in both of the bundles below)
  const css = await write('css', 'everwake', 'css', (await squeezeStyles(ROOT, stylesheetsOf(html), transform)).join(''));
  // (It imports others: bundled, not only squeezed. Its art stays where it is.)
  const reach = await bundle('css/reach', { entryPoints: ['css/reach.css'], external: ['../assets/*'], sourcemap: false });
  renamed['src/ui/helm.js'] = { '../../css/reach.css': `../../${reach}` };
  const crew = await bundle('src/crew-orders', { entryPoints: ['tools/browser/mockups/four-bells/lab.js'] }, 'tools/');
  const frame = await write('tools', 'crew-orders', 'html', documentHtml(true, `../${crew}`));
  renamed['src/ui/crewOrders.js'] = { './tools/crew-orders.html': `./${frame}` };
  const js = await bundle('src/playtest', { stdin: { contents: ENTRY, resolveDir: ROOT, sourcefile: 'playtest.js' } });
  await writeFile(join(out, PLAYTEST_PAGE), playtestHtml(html, { css, js, reach }));

  // Everything else as it is: the art, and the sounds that lie in src/.
  for (const name of ['favicon.svg', '.nojekyll']) await cp(join(ROOT, name), join(out, name));
  const stampedFolder = join(ROOT, STAMPED);
  await cp(join(ROOT, 'assets'), join(out, 'assets'), { recursive: true, filter: (from) => !/\.blend\d*$/.test(from) && !(from + sep).startsWith(stampedFolder) });
  await mkdir(join(out, STAMPED), { recursive: true });
  for (const [path, given] of Object.entries(art)) await cp(join(ROOT, path), join(out, given));
  await copySounds(ROOT, out);
  console.log(`${await asked.check(out)} addresses in the code, styles and pages, each of a file that is there`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = resolve(process.argv[2] ?? join(ROOT, '_playtest'));
  await stage(out);
  console.log(`Private phone playtest in ${out} — ${PLAYTEST_PAGE}`);
}
