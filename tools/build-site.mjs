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
 *  - A module finds its art and sound from its own address (`import.meta.url`).
 *    In one file that would be the file's, so each is given the address it had.
 *  - The worker (render/landmarkWorker.js) is a page of its own: a file of its own.
 */
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, transform } from 'esbuild';
import { isPublicAsset, siteHtml, stylesheetsOf } from './site-parts.mjs';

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

/** Each module's `import.meta.url` as it was, from the bundle at `entry`. */
const ownAddress = (entry) => ({
  name: 'own-address',
  setup(b) {
    b.onLoad({ filter: /\.js$/ }, async ({ path }) => {
      const text = await readFile(path, 'utf8');
      if (!text.includes('import.meta.url')) return null;
      const rel = relative(dirname(join(REPO, entry)), path).split(sep).join('/');
      return { contents: text.replaceAll('import.meta.url', `new URL(${JSON.stringify(rel)}, import.meta.url).href`), loader: 'js' };
    });
  },
});
for (const entry of ENTRIES) {
  const { metafile } = await build({
    absWorkingDir: REPO, entryPoints: [entry], outfile: join(OUT, entry), bundle: true, format: 'esm', target: 'esnext', charset: 'utf8', external: ['node:*'],
    minifyWhitespace: true, legalComments: 'inline', sourcemap: true, metafile: true, logLevel: 'warning', plugins: [ownAddress(entry)],
  });
  // A transitive import would ship the private generator even without a standalone file.
  const privateFiles = Object.keys(metafile.inputs).filter(f =>
    /^(?:tools\/|src\/world\/(?:campaign|reach)\.js(?:\?|$)|src\/systems\/playtestSlot\.js(?:\?|$))/.test(f));
  if (privateFiles.length) throw new Error('Private preview code in public bundle: ' + privateFiles.join(', '));
  const [size] = Object.entries(metafile.outputs).filter(([f]) => f.endsWith('.js')).map(([, o]) => o.bytes);
  console.log(`${entry}: ${Object.keys(metafile.inputs).length} modules, ${(size / 1024).toFixed(0)} KB`);
}

// The stylesheets, in index.html's order, in the folder they were in (their paths to fonts and art stand).
const html = await readFile(join(REPO, 'index.html'), 'utf8');
const sheets = stylesheetsOf(html);
if (!sheets.length) throw new Error('index.html has no stylesheets to join');
const css = [];
for (const file of sheets) {
  const { code, warnings } = await transform(await readFile(join(REPO, file), 'utf8'), { loader: 'css', minifyWhitespace: true, target: 'esnext', charset: 'utf8', sourcefile: file });
  if (warnings.length) throw new Error(`${file}: ${warnings.map((w) => `${w.location?.line}: ${w.text}`).join('; ')}`);
  css.push(code);
}
await mkdir(join(OUT, 'css'), { recursive: true });
await writeFile(join(OUT, 'css/everwake.css'), css.join(''));
console.log(`css/everwake.css: ${sheets.length} stylesheets, ${(css.join('').length / 1024).toFixed(0)} KB`);
const shipped = { css: css.join(''), js: await readFile(join(OUT, 'src/main.js'), 'utf8') };
await writeFile(join(OUT, 'index.html'), siteHtml(html, shipped));
// All that can ask for a file: the page, its styles, its code and the worker's.
const asks = html + shipped.css + (await Promise.all(ENTRIES.map((e) => readFile(join(OUT, e), 'utf8')))).join('');

// Everything else as it is: the art (not the Reach's), and the sounds that lie in src/.
await cp(join(REPO, 'favicon.svg'), join(OUT, 'favicon.svg'));
await cp(join(REPO, 'assets'), join(OUT, 'assets'), { recursive: true, filter: (f) => isPublicAsset(relative(REPO, f).split(sep).join('/'), asks) });
for (const e of await readdir(join(REPO, 'src'), { recursive: true, withFileTypes: true })) {
  if (!e.isFile() || extname(e.name) === '.js') continue;
  const from = join(e.parentPath ?? e.path, e.name);
  await cp(from, join(OUT, relative(REPO, from)));
}
console.log(`wrote ${OUT}`);
