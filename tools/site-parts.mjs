/**
 * What the public site (tools/build-site.mjs) and the Drowned Reach playtest (tools/stage-site.mjs) are both built with.
 * esbuild itself is handed in by them, never imported here: the tests run without it.
 */
import { createHash } from 'node:crypto';
import { cp, readFile, readdir } from 'node:fs/promises';
import { extname, join, relative, sep } from 'node:path';

const LINK = /[ \t]*<link rel="stylesheet" href="(css\/[^"]+)">\r?\n/g;
const ENTRY = '<script type="module" src="src/main.js"></script>';

/** The stylesheets index.html asks for, in its order. */
export const stylesheetsOf = (html) => [...html.matchAll(LINK)].map((m) => m[1]);

/** A short name for what is in a file. */
export const stamp = (text) => createHash('sha256').update(text).digest('hex').slice(0, 10);

/**
 * index.html as deployed: one stylesheet in the first one's place, and each file asked for by what is in it. The host
 * lets a browser keep a file for ten minutes without asking, so just after a deploy the new page could be given the
 * last one's code; under a name of its own it can't be.
 * @param {string} html index.html
 * @param {{ css: string, js: string }} built the joined stylesheet and the bundle
 */
export const siteHtml = (html, { css, js }) => bundledHtml(html, { css: `css/everwake.css?v=${stamp(css)}`, js: `src/main.js?v=${stamp(js)}` });

/** index.html asking for the one stylesheet and the one script at the addresses given. */
export function bundledHtml(html, { css, js }) {
  if (html.split(ENTRY).length !== 2) throw new Error('index.html does not load src/main.js as expected');
  let first = true;
  return html
    .replace(LINK, () => { const l = first ? `  <link rel="stylesheet" href="${css}">\n` : ''; first = false; return l; })
    .replace(ENTRY, `<script type="module" src="${js}"></script>`);
}

/**
 * What the public game never holds, by its path from the repository's root: the private world and its tools, and Lantern
 * Isle in 3D with its page, sounds, styles and art (any script of ours named `isle…`). The public build stops if one of its scripts or stylesheets has any.
 */
const PRIVATE = /^(?:tools\/|src\/world\/(?:campaign|reach)\.js|src\/systems\/playtestSlot\.js|src\/\w+\/isle(?:\/|[A-Z])|css\/(?:isle|reach)\.css|assets\/harbour(?:\/|$))/;

/** Those of `paths` (from the root, with `/`, any `?options` after them) that must stay out of the public game. */
export const privateAmong = (paths) => paths.filter((path) => PRIVATE.test(path));

/** Names of Lantern Isle's own code, styles and art. No module, stylesheet or page of the public game writes one. */
const ISLE_WORDS = /\b(?:makeIsle|prefetchIsle|isle(?:Home|Visit|Audio|Mix|Loop))\b|\bdata-isle\b|(?:\.|class=")isle-[a-z]+|\bassets\/harbour\b/g;

/** What of Lantern Isle in 3D is written in `text`, a script, stylesheet or page of the public game: nothing, or the build stops. */
export const isleIn = (text) => [...new Set(text.match(ISLE_WORDS) ?? [])];

/** Art only the Drowned Reach draws: it is in the playtest's own copy, and is not put on the public site. */
const REACH_ART = ['assets/ui/reach/', 'assets/models/lantern-skiff'];

/**
 * Does the file at `path` (from the repository's root, with `/`) belong on the public site? Not a model's source, nor
 * Lantern Isle's art. The Reach's other art only once the public game's own code or styles (`shipped`) ask for it.
 */
export function isPublicAsset(path, shipped) {
  if (/\.blend\d*$/.test(path) || privateAmong([path]).length) return false;
  const art = REACH_ART.find((p) => path.startsWith(p));
  return !art || shipped.includes(art.slice('assets/'.length));
}

/** How a bundle is made: names kept (only spaces and comments go), so an error a player sends still reads, and a source map beside it. */
export const BUNDLE = Object.freeze({
  bundle: true, format: 'esm', target: 'esnext', charset: 'utf8', external: ['node:*'],
  minifyWhitespace: true, legalComments: 'inline', sourcemap: true, metafile: true, logLevel: 'warning',
});

const slashed = (path) => path.split(sep).join('/');

/**
 * A module's text asking for files by the names they have been given.
 * @param {string} text
 * @param {string} module what to call it in an error
 * @param {Record<string, string>} names files it asks for by name, and the names they have been given
 */
export function givenNames(text, module, names) {
  for (const [name, given] of Object.entries(names)) {
    const parts = text.split(`'${name}'`);
    if (parts.length !== 2) throw new Error(`${module} does not ask for '${name}' exactly once`);
    text = parts.join(`'${given}'`);
  }
  return text;
}

/** A file's name with what is in it added: `isle.glb.gz` as `isle-0a1b2c3d4e.glb.gz`. */
export const stampedName = (name, contents) => name.replace(/\.|$/, (dot) => `-${stamp(contents)}${dot}`);

/**
 * `text` asking for the art in a folder by its stamped names. (Whatever it still asks for there by another name, or by one
 * put together as the game runs, is found by `unstamped`: in comments it does no harm.)
 * @param {string} text a module's or stylesheet's
 * @param {Record<string, string>} art by path from the root, `assets/harbour/isle.glb.gz`: the stamped path
 */
export const stampArt = (text, art) => Object.entries(art).reduce((t, [path, given]) => t.replaceAll(path, given), text);

/** What a built script or stylesheet asks for in the art's folders by a name that is not a stamped one: none, or the build must stop. */
export function unstamped(text, art) {
  const given = new Set(Object.values(art));
  const folders = [...new Set(Object.keys(art).map((path) => path.slice(0, path.lastIndexOf('/') + 1)))];
  return folders.flatMap((folder) => text.split(folder).slice(1).map((rest) => folder + /^[\w.@/-]*/.exec(rest)[0])).filter((path) => !given.has(path));
}

/**
 * A module finds its art and sound, and the options it was asked for with, from its own address (`import.meta.url`). In
 * one file that would be the file's, so it is given the address it had.
 * @param {string} text
 * @param {string} address the module's own, from the bundle's folder, with any `?options`
 */
export const atOwnAddress = (text, address) =>
  text.replaceAll('import.meta.url', () => `new URL(${JSON.stringify(address)}, import.meta.url).href`);

/**
 * The esbuild plugin that does both, and has each module read for what else it asks for.
 * @param {string} root the repository
 * @param {string} folder the bundle's, from the root (`src`)
 * @param {{ renamed?: Record<string, Record<string, string>>, art?: Record<string, string>, read?: (text: string, module: string) => Promise<void> }} [with]
 *   `renamed`: by module from the root, `names` as above; `art`: as `stampArt` has it; `read`: site-asks.mjs
 */
export const ownAddress = (root, folder, { renamed = {}, art = {}, read = async () => {} } = {}) => ({
  name: 'own-address',
  setup(b) {
    b.onLoad({ filter: /\.m?js$/ }, async ({ path, suffix }) => {
      const module = slashed(relative(root, path));
      const text = stampArt(givenNames(await readFile(path, 'utf8'), module, renamed[module] ?? {}), art);
      await read(text, module);
      return { contents: atOwnAddress(text, slashed(relative(join(root, folder), path)) + suffix), loader: 'js' };
    });
    b.onLoad({ filter: /\.css$/ }, async ({ path }) => ({ contents: stampArt(await readFile(path, 'utf8'), art), loader: 'css' }));
  },
});

/** The one script or stylesheet a build made, from the root. Stops the build if it is not whole: it made another beside it, or left out a module. */
export function onlyOutput({ outputs }) {
  const files = Object.keys(outputs).filter((f) => !f.endsWith('.map'));
  if (files.length !== 1) throw new Error(`One file was to be built, not ${files.join(', ')}`);
  // (Node's own are for the tests and simulators, and asked for only there. An `import()` in a `try` that finds no file is no error to esbuild.)
  const left = outputs[files[0]].imports.filter((i) => i.external && i.kind !== 'url-token' && !(i.kind === 'dynamic-import' && i.path.startsWith('node:')));
  if (left.length) throw new Error(`${files[0]} would still ask for ${left.map((i) => i.path).join(', ')}`);
  return files[0];
}

/** The stylesheets `files`, each without its spaces and comments. Their paths to fonts and art stand while they stay in `css/`. */
export async function squeezeStyles(root, files, transform) {
  const made = await Promise.all(files.map(async (file) =>
    transform(await readFile(join(root, file), 'utf8'), { loader: 'css', minifyWhitespace: true, target: 'esnext', charset: 'utf8', sourcefile: file })));
  return made.map(({ code, warnings }, i) => {
    if (warnings.length) throw new Error(`${files[i]}: ${warnings.map((w) => `${w.location?.line}: ${w.text}`).join('; ')}`);
    return code;
  });
}

/** The sounds that lie among the modules in `src/`, copied to where the modules look for them. */
export async function copySounds(root, out) {
  for (const e of await readdir(join(root, 'src'), { recursive: true, withFileTypes: true })) {
    if (!e.isFile() || extname(e.name) === '.js') continue;
    const from = join(e.parentPath ?? e.path, e.name);
    await cp(from, join(out, relative(root, from)));
  }
}
