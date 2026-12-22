/**
 * Photographs the Lantern Skiff close to (tools/browser/skiff.html).
 *
 * Usage: node tools/browser/skiff-shot.mjs <folder> <name>=<query> [<name>=<query> …]
 *   e.g. node tools/browser/skiff-shot.mjs shots side= "night=storm=1&dark=1" "stern=turn=1&fitted=1"
 */
import { startSession } from './cdp.mjs';

const [folder, ...views] = process.argv.slice(2);
if (!folder || !views.length) throw new Error('usage: node tools/browser/skiff-shot.mjs <folder> <name>=<query> …');
const s = await startSession();
try {
  for (const view of views) {
    const cut = view.indexOf('=');
    const [name, query] = [view.slice(0, cut), view.slice(cut + 1)];
    const w = Number(new URLSearchParams(query).get('w') ?? 1200);
    await s.setViewport({ w, h: Math.round(w * 2.75 / 3.3), dpr: 1, mobile: false });
    await s.send('Page.navigate', { url: `${s.appUrl}tools/browser/skiff.html?${query}` });
    const end = Date.now() + 20000;
    while (Date.now() < end && !(await s.ev('document.body?.dataset.ready === "1"'))) {
      const failed = s.logs.find((l) => /^EXC/.test(String(l)));
      if (failed) throw new Error(failed);
      await s.wait(60);
    }
    await s.wait(80);
    await s.screenshot(`${folder}/${name}.png`);
  }
  const errors = s.logs.filter((l) => /EXC|error|warn/i.test(String(l)));
  if (errors.length) console.log('console:', errors.slice(0, 6));
} finally {
  await s.close();
}
