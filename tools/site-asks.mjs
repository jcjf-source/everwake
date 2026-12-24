/**
 * Whatever a built site asks the host for must be there. esbuild follows the modules' plain imports by itself; the rest
 * a page asks for by address as it runs: art, sounds, a worker, a stylesheet, a page in a frame. In development they are
 * all there. In a build a new one can be missing, and nobody finds out before a player gets that far.
 *
 * So each module is read as it is bundled, and the finished pages and stylesheets after it. The build stops, naming the
 * module and the address, when
 *  - an address is of no file in the built site (a script, stylesheet or page has to be built and given its name first), or
 *  - it can't be told what is asked for: `import(name)`, `new URL(name, import.meta.url)`, `document.baseURI`, a script's
 *    or stylesheet's name put together as the game runs. Write the folder out where the address is made:
 *    `new URL(`../../assets/cards/${file}`, import.meta.url)`.
 * There is no list of files to keep. Used by build-site.mjs and stage-site.mjs. esbuild's `transform` is handed in.
 */
import { readFile, readdir } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';

const CODE = 'm?js|css|html?';
const FILE = `${CODE}|json|webp|png|jpe?g|svg|gif|avif|ico|mp3|ogg|wav|m4a|glb|gltf|gz|wasm|woff2?`;
const isCode = (address) => new RegExp(`\\.(?:${CODE})$`).test(address);
const isFile = (address) => new RegExp(`\\.(?:${FILE})$`).test(address);
/** An address into one of the site's own folders. */
const OURS = /^(?:\.{0,2}\/)*(?:src|css|tools|assets)\//;
const ELSEWHERE = /^(?:[a-z][a-z+.-]*:|\/\/|#|\?|$)/i;

const LITERAL = String.raw`"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\x60(?:[^\x60\\]|\\.)*\x60`;
const SPECIFIER = new RegExp(String.raw`\b(?:from|import)\s*(?:${LITERAL})|\bimport\((?:"[^"]*"|'[^']*')(?=[,)])`, 'g');
const OWN_ADDRESS = new RegExp(String.raw`\bnew URL\((?:(${LITERAL}),)?import\.meta\.url\)`, 'g');
// (The page's own address, whole or with other `?options`, leads nowhere else.)
const PAGE_ADDRESS = new RegExp(String.raw`\bnew URL\((?:["']\?[^"']*["'],)?(?:window\.)?location(?:\.href)?\)`, 'g');
const WRITTEN = new RegExp(String.raw`(?:["'\x60]|\burl\(|\b(?:src|href)=)(?<address>(?:\.{0,2}/)*[\w@][\w@./-]*|(?:\.{0,2}/)+)(?=(?<end>["'\x60)?#>]|$)|(?<more>\$\{)?)`, 'g');

/**
 * What a module asks for by address, and what can't be told. The text has been through esbuild: no comments, no spaces.
 * @param {string} code
 * @param {string} module the module's own address, from the site's root: what `import.meta.url` is
 * @param {string} page the folder of the page it runs in, from the site's root ('' or ending in `/`)
 * @returns {{ asks: { by: string, address: string, bases: string[], more?: boolean, tail?: string }[], strays: string[] }}
 */
export function asksOf(code, module, page = '') {
  const asks = [], strays = [];
  const stray = (what, at) => strays.push(`${module}: ${what}: ${code.slice(Math.max(0, at - 30), at + 60).trim()}`);
  for (const { index } of code.matchAll(/(?<![\w$.])import\((?!(?:"[^"]*"|'[^']*')[,)])/g)) stray('imports a module by a name made as it runs', index);
  // (Blanked, not cut: a place in the rest is still its place in the code.)
  const blank = (text) => ' '.repeat(text.length);
  let rest = code.replace(OWN_ADDRESS, (all, literal) => {
    if (!literal) return blank(all);
    const text = literal.slice(1, -1), cut = literal[0] === '`' ? text.indexOf('${') : -1;
    asks.push(cut < 0 ? { by: module, address: text, bases: [module] }
      : { by: module, address: text.slice(0, cut), bases: [module], more: true, tail: text.slice(text.lastIndexOf('}') + 1) });
    return blank(all);
  });
  rest = rest.replace(PAGE_ADDRESS, blank).replace(SPECIFIER, blank);
  for (const { index } of rest.matchAll(/\bimport\.meta\b/g)) stray('uses its own address in a way the build can’t follow', index);
  for (const { index } of rest.matchAll(/\bnew URL\(|\bbaseURI\b/g)) stray('makes an address the build can’t follow', index);
  for (const { index } of rest.matchAll(new RegExp(String.raw`(?:\}[\w.-]*|["'])\.(?:${CODE})["'\x60?]`, 'g'))) stray('makes the name of a script, stylesheet or page as it runs', index);

  for (const { groups: { address, end, more } } of rest.matchAll(WRITTEN)) {
    const ours = OURS.test(address), whole = !more && end !== undefined && isFile(address);
    if (!ours && !(whole && (isCode(address) || address.includes('/')))) continue;
    // Written from the page's folder. (A list of sounds or pictures may be written from its module's.)
    const bases = ours || isCode(address) ? [page] : [page, module];
    asks.push({ by: module, address, bases, ...(whole ? {} : { more: true }) });
  }
  return { asks, strays };
}

/** What a stylesheet at `sheet` (its address from the root) asks for. */
export function sheetAsks(css, sheet) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return {
    asks: [...text.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^"')\s]+))/g)].map((m) => m[1] ?? m[2] ?? m[3])
      .filter((address) => !ELSEWHERE.test(address)).map((address) => ({ by: sheet, address, bases: [sheet] })),
    strays: /@import\b/.test(text) ? [`${sheet}: an @import is left in it, which a browser passes over or fetches by itself`] : [],
  };
}

/** What a page at `at` asks for, but for its own scripts, which are given back as `scripts`. */
export function pageAsks(html, at) {
  const asks = [], strays = [], scripts = [];
  const markup = html.replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<style\b[^>]*>([\s\S]*?)<\/style>/g, (_, css) => {
      const own = sheetAsks(css, at);
      asks.push(...own.asks);
      strays.push(...own.strays);
      return '';
    })
    .replace(/(<script\b([^>]*)>)([\s\S]*?)<\/script>/g, (_, tag, attributes, text) => {
      const type = /\btype="([^"]*)"/.exec(attributes)?.[1] ?? '';
      if (type === 'importmap') strays.push(`${at}: an import map is left in it`);
      else if (text.trim() && /^(?:module|text\/javascript|)$/.test(type)) scripts.push(text);
      return tag;
    });
  for (const m of markup.matchAll(/\s(?:src|href|poster)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    const address = m[1] ?? m[2];
    if (!ELSEWHERE.test(address)) asks.push({ by: at, address, bases: [at] });
  }
  return { asks, strays, scripts };
}

/** `address` as asked for from `base`, from the site's root; null if it is outside the site (which may be in a folder of any name). */
function resolved(address, base) {
  const root = 'http://host/site/';
  const { href, origin, pathname } = new URL(address, root + base);
  return href.startsWith(root) ? decodeURIComponent((origin + pathname).slice(root.length)) : null;
}

/** Those of `asks` that none of `files` (from the root, with `/`) answers, a line each. */
export function unanswered(asks, files) {
  const held = new Set(files);
  const answers = ({ address, more, tail = '' }, base) => {
    const at = resolved(address, base);
    if (at === null) return false;
    if (!more) return held.has(at);
    // Part of an address: some file must begin so, within a folder. Never code, whose names are the build's to give.
    return at.includes('/') && !isCode(tail.split('?')[0]) && files.some((f) => f.startsWith(at) && f.endsWith(tail.split('?')[0]) && !isCode(f));
  };
  return [...new Set(asks.filter((ask) => !ask.bases.some((base) => answers(ask, base)))
    .map(({ by, address, more, tail = '' }) => `${by}: asks for ${address}${more ? `…${tail}` : ''}, which is not in the built site`))];
}

/** Collects what is asked for while a site is built. @param {typeof import('esbuild').transform} transform */
export function siteAsks(transform) {
  const asks = [], strays = [];
  const keep = (found) => { asks.push(...found.asks); strays.push(...found.strays); };
  const read = async (text, module, page) => {
    const { code } = await transform(text, { loader: 'js', target: 'esnext', charset: 'utf8', legalComments: 'none', minifyWhitespace: true, minifySyntax: true, logLevel: 'silent' });
    return asksOf(code, module, page);
  };
  return {
    /** For a bundle that is for a page in the folder `page`: `read` each module that goes into it, and then what was `made` of them. */
    bundle(page = '') {
      const parts = [];
      return {
        async read(text, module) { parts.push({ text, found: await read(text, module, page) }); },
        /** (What esbuild left out, as nothing in this bundle uses it, is not asked for.) */
        made(output) {
          for (const { text, found } of parts) keep({ ...found, asks: found.asks.filter(({ address }) => output.includes(address) || !text.includes(address)) });
        },
      };
    },
    /** Read the finished site's pages and stylesheets, and stop if anything asked for is not in it. */
    async check(out) {
      const files = (await readdir(out, { recursive: true, withFileTypes: true })).filter((e) => e.isFile())
        .map((e) => relative(out, join(e.parentPath ?? e.path, e.name)).split(sep).join('/'));
      for (const file of files) {
        if (file.endsWith('.css')) keep(sheetAsks(await readFile(join(out, file), 'utf8'), file));
        if (!/\.html?$/.test(file)) continue;
        const { scripts, ...page } = pageAsks(await readFile(join(out, file), 'utf8'), file);
        keep(page);
        const folder = dirname(file) === '.' ? '' : `${dirname(file)}/`;
        for (const text of scripts) keep(await read(text, file, folder));
      }
      const wrong = [...strays, ...unanswered(asks, files)];
      if (wrong.length) throw new Error(`The built site would ask for files it does not have (tools/site-asks.mjs):\n  ${wrong.join('\n  ')}`);
      return asks.length;
    },
  };
}
