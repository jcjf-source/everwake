/**
 * The list of pages under tools/: every HTML page a person opens by hand
 * (benches, galleries, mockups), found on disk each time it is asked for, so
 * a new page shows up without being added anywhere.
 *
 * The dev server (serve.mjs) shows it at /tools/.
 */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const SKIP_DIRS = new Set(['node_modules', 'baked']);
const IMAGE = /\.(png|jpe?g|webp)$/i;
const HEAD_BYTES = 6000;

const unescapeHtml = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const oneLine = (s) => s.replace(/\s+/g, ' ').trim();
const capital = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** A page's title and a line about it, read from the top of its HTML. */
export function describePage(html) {
  const head = html.slice(0, HEAD_BYTES);
  const title = /<title>([\s\S]*?)<\/title>/i.exec(head);
  const meta = /<meta\s+name=["']description["']\s+content=["']([^"']*)["']/i.exec(head);
  // Else the first comment's first paragraph: the dev pages open with one that says what they are.
  const comment = /<!--([\s\S]*?)-->/.exec(head.replace(/^\s*<!doctype[^>]*>/i, ''));
  let about = meta ? meta[1] : comment ? comment[1].trim().split(/\n\s*\n/)[0] : '';
  about = oneLine(unescapeHtml(about)).replace(/^Dev tool:\s*/i, '');
  // Its first sentence is enough to tell pages apart.
  about = about.replace(/^(.*?[.!?])\s+[A-Z?].*$/, '$1');
  if (about.length > 240) about = `${about.slice(0, 237).trimEnd()}…`;
  if (about) about = about[0].toUpperCase() + about.slice(1);
  return {
    title: title ? capital(oneLine(unescapeHtml(title[1])).replace(/^Everwake\s*(?:[—–-]\s*)?(?=\S)/i, '')) : '',
    about,
  };
}

async function walk(dir, rel, out) {
  const entries = await readdir(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  const here = { rel, html: [], images: [] };
  for (const e of entries) {
    if (e.name.startsWith('.') || e.name.startsWith('_')) continue;
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) await walk(join(dir, e.name), `${rel}${e.name}/`, out);
    } else if (/\.html$/i.test(e.name)) {
      here.html.push(e.name);
    } else if (IMAGE.test(e.name)) {
      here.images.push(e.name);
    }
  }
  out.push(here);
}

/**
 * Every page under `<root>/tools`, in groups:
 * `{ pages: [page], mockups: [{ name, pages: [page], images: [url] }] }`,
 * a page being `{ url, path, title, about }`. A mockup folder with no page of
 * its own (screenshots only) lists its pictures.
 */
export async function findPages(root) {
  const dirs = [];
  await walk(join(root, 'tools'), 'tools/', dirs);
  const pages = [];
  const mockups = new Map();
  for (const d of dirs) {
    const m = /^tools\/(?:.*\/)?mockups\/([^/]+)\//.exec(d.rel);
    const list = [];
    for (const name of d.html) {
      const text = await readFile(join(root, d.rel, name), 'utf8');
      const { title, about } = describePage(text);
      const path = d.rel + name;
      list.push({ url: `/${name === 'index.html' ? d.rel : path}`, path, title: title || name, about });
    }
    if (!m) {
      pages.push(...list);
      continue;
    }
    const group = mockups.get(m[1]) ?? { name: m[1], pages: [], images: [] };
    group.pages.push(...list);
    group.images.push(...d.images.map((n) => `/${d.rel}${n}`));
    mockups.set(m[1], group);
  }
  const groups = [...mockups.values()].sort((a, b) => a.name.localeCompare(b.name));
  for (const g of groups) if (g.pages.length) g.images = [];
  return { pages: pages.filter((p) => p.path !== 'tools/index.html'), mockups: groups.filter((g) => g.pages.length || g.images.length) };
}

const pageItem = (p) => `<li data-find="${escapeHtml(`${p.title} ${p.path} ${p.about}`.toLowerCase())}">
  <a href="${escapeHtml(p.url)}">${escapeHtml(p.title)}</a>
  <code>${escapeHtml(p.path)}</code>
  ${p.about ? `<p>${escapeHtml(p.about)}</p>` : ''}
</li>`;

const imageItem = (url, group) => {
  const name = url.split('/').pop();
  return `<li data-find="${escapeHtml(`${group} ${name}`.toLowerCase())}"><a href="${escapeHtml(url)}">${escapeHtml(name)}</a></li>`;
};

/** The list as a page. */
export function pagesHtml({ pages, mockups }) {
  const count = pages.length + mockups.reduce((n, g) => n + g.pages.length, 0);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Everwake tools and mockups</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0 auto; padding: 2rem 1.25rem 4rem; max-width: 60rem; background: #14181a; color: #e6e1d3; font: 16px/1.5 system-ui, sans-serif; }
  h1 { margin: 0 0 0.25rem; font-size: 1.6rem; }
  h2 { margin: 2.2rem 0 0.6rem; font-size: 1.15rem; color: #d9b25f; border-bottom: 1px solid #2c3436; padding-bottom: 0.3rem; }
  h3 { margin: 1.3rem 0 0.3rem; font-size: 1rem; }
  .lede { margin: 0 0 1rem; color: #a9a696; }
  input { width: 100%; box-sizing: border-box; padding: 0.6rem 0.8rem; font: inherit; color: inherit; background: #1d2325; border: 1px solid #3a4447; border-radius: 6px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { padding: 0.45rem 0; }
  a { color: #f0d9a0; font-weight: 600; text-decoration: none; }
  a:hover, a:focus-visible { text-decoration: underline; }
  code { margin-left: 0.5rem; font-size: 0.8rem; color: #8a9390; }
  p { margin: 0.1rem 0 0; color: #b8b4a4; font-size: 0.92rem; }
  .shots { display: flex; flex-wrap: wrap; gap: 0 1.2rem; }
  .shots li { padding: 0.15rem 0; }
  .shots a { font-weight: 400; font-size: 0.9rem; }
  [hidden] { display: none !important; }
</style>
</head>
<body>
<h1>Everwake tools and mockups</h1>
<p class="lede">${count} pages under <code style="margin:0">tools/</code>, read from disk: a new page appears here by itself. <a href="/">The game</a></p>
<input id="find" type="search" placeholder="Find a page (model, pack, loot…)" autofocus aria-label="Find a page">

<section>
<h2>Benches and galleries</h2>
<ul>
${pages.map(pageItem).join('\n')}
</ul>
</section>

<section>
<h2>Mockups</h2>
${mockups.map((g) => `<div class="group">
<h3>${escapeHtml(g.name)}</h3>
${g.pages.length ? `<ul>\n${g.pages.map(pageItem).join('\n')}\n</ul>` : `<p>Screenshots only.</p>\n<ul class="shots">\n${g.images.map((u) => imageItem(u, g.name)).join('\n')}\n</ul>`}
</div>`).join('\n')}
</section>

<script>
  const find = document.getElementById('find');
  find.addEventListener('input', () => {
    const words = find.value.toLowerCase().split(/\\s+/).filter(Boolean);
    for (const li of document.querySelectorAll('li[data-find]')) {
      li.hidden = !words.every((w) => li.dataset.find.includes(w));
    }
    for (const box of document.querySelectorAll('.group, section')) {
      box.hidden = !box.querySelector('li[data-find]:not([hidden])');
    }
  });
</script>
</body>
</html>
`;
}
