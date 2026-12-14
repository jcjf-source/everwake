/**
 * Screenshots the cave bench (tools/browser/interior.html): a generated cave
 * interior drawn by the game's WebGL terrain, at the mouth and again after
 * walking to the heart, and prints what the draws cost.
 *
 * Usage: node tools/browser/interior.mjs <out-prefix> [query] [viewport]
 *   e.g. node tools/browser/interior.mjs shots/cave "rooms=3&fog=3" phone
 *   writes <out-prefix>-mouth.png and <out-prefix>-heart.png.
 * `viewport`: desktop (1440×900, the default) or phone (390×844 at 3×).
 * Starts its own dev server (port 8137) and headless Chrome; see cdp.mjs.
 */
import { startSession } from './cdp.mjs';

const out = process.argv[2];
if (!out) throw new Error('usage: node tools/browser/interior.mjs <out-prefix> [query] [desktop|phone]');
const query = process.argv[3] ?? '';
const phone = process.argv[4] === 'phone';
const s = await startSession();
try {
  await s.setViewport(phone ? { w: 390, h: 844, dpr: 3, mobile: true } : { w: 1440, h: 900, dpr: 1, mobile: false });
  await s.send('Page.navigate', { url: `${s.appUrl}tools/browser/interior.html?${query}` });
  const end = Date.now() + 15000;
  while (Date.now() < end && !(await s.ev('document.body?.dataset.ready === "1"'))) await s.wait(100);
  await s.wait(400);
  await s.screenshot(`${out}-mouth.png`);
  await s.ev('window.caveBench.toHeart()');
  const walked = Date.now() + 15000;
  while (Date.now() < walked && !(await s.ev('window.caveBench.arrived()'))) await s.wait(100);
  await s.wait(400);
  await s.screenshot(`${out}-heart.png`);
  const cost = await s.ev('JSON.stringify(window.caveBench.cost())');
  console.log(`cost: ${cost}`);
  const errors = s.logs.filter((l) => /^EXC|error/i.test(String(l)));
  if (errors.length) console.log('console:', errors);
  console.log(`wrote ${out}-mouth.png and ${out}-heart.png`);
} finally {
  await s.close();
}
