/**
 * Photographs a contact sheet of chosen 3D models (tools/browser/model-sheet.html), to look at while carving
 * them: each from the map's three-quarter view, and from the other side too.
 *
 * Usage: node tools/browser/model-sheet.mjs <out.png> <key,key,…> [cols] [size]
 *   e.g. node tools/browser/model-sheet.mjs /tmp/chest.png chest,chestOpen 4 420
 * EVERWAKE_PORT=8141 picks the dev server's port (so several can run at once). Starts headless Chrome; see cdp.mjs.
 */
import { startSession } from './cdp.mjs';

const [out, keys, cols = '4', size = '420'] = process.argv.slice(2);
if (!out || !keys) throw new Error('usage: node tools/browser/model-sheet.mjs <out.png> <key,key,…> [cols] [size]');
const s = await startSession();
try {
  const n = keys.split(',').length * 2;
  const rows = Math.ceil(n / Number(cols));
  await s.setViewport({ w: Number(cols) * (Number(size) + 6) + 12, h: Math.min(4000, rows * (Number(size) + 34) + 12), dpr: 1, mobile: false });
  await s.send('Page.navigate', { url: `${s.appUrl}tools/browser/model-sheet.html?keys=${encodeURIComponent(keys)}&cols=${cols}&size=${size}&views=2` });
  const end = Date.now() + 20000;
  while (Date.now() < end && !(await s.ev('document.body?.dataset.ready === "1"'))) await s.wait(100);
  await s.wait(200);
  await s.screenshot(out);
  const errors = s.logs.filter((l) => /^EXC/i.test(String(l)));
  if (errors.length) console.log('console:', errors.slice(0, 5));
  console.log(`wrote ${out}`);
} finally {
  await s.close();
}
