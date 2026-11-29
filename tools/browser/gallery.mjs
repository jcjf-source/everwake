/**
 * Screenshots the model gallery (tools/browser/gallery.html): every 3D
 * figure on a strip of ground, drawn by the game's WebGL terrain.
 *
 * Usage: node tools/browser/gallery.mjs <out.png> [query]
 *   e.g. node tools/browser/gallery.mjs shots/models.png "size=90&angle=30"
 * Starts its own dev server (port 8137) and headless Chrome; see cdp.mjs.
 */
import { startSession } from './cdp.mjs';

const out = process.argv[2];
if (!out) throw new Error('usage: node tools/browser/gallery.mjs <out.png> [query]');
const query = process.argv[3] ?? '';
const s = await startSession();
try {
  await s.setViewport({ w: 1440, h: 900, dpr: 1, mobile: false });
  await s.send('Page.navigate', { url: `${s.appUrl}tools/browser/gallery.html?${query}` });
  const end = Date.now() + 10000;
  while (Date.now() < end && !(await s.ev('document.body?.dataset.ready === "1"'))) await s.wait(100);
  await s.wait(300);
  await s.screenshot(out);
  const errors = s.logs.filter((l) => /error/i.test(l.level ?? l.type ?? ''));
  if (errors.length) console.log('console:', errors);
  console.log(`wrote ${out}`);
} finally {
  await s.close();
}
