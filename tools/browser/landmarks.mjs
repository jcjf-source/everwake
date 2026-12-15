/**
 * Pictures of the landmarks (src/render/landmarkSites.js: the lairs and the
 * lookouts) on a patch of plain ground, drawn by the game's own WebGL
 * terrain (tools/browser/landmarks.html): quicker than walking up to each in
 * a world (wilds.mjs --near lair), and from any side.
 *
 *   node tools/browser/landmarks.mjs <outDir> [--type lair|lookout|sites] [--country id,id]
 *        [--size 90] [--turn 38] [--angle 0] [--lord 0,1] [--sighted] [--spent] [--still] [--up 1.3]
 *        [--w 900] [--h 800]
 *
 * `--type sites`: the ordinary sites as each country dresses them
 * (siteDressing.js). `--turn`: the hour, as the world clock's turn (38 the
 * afternoon, 58 night). `--angle`: the map turned, in degrees. `--lord`: the
 * country's lord on these of the six hexes round the lair (0 … 5, from the
 * east, the way hexNeighbors counts). `--sighted`: as seen from afar, through
 * the fog. `--still`: as with reduced motion.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { startSession } from './cdp.mjs';

const argv = process.argv.slice(2);
const arg = (name, fallback) => { const i = argv.indexOf(`--${name}`); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : fallback; };
const has = (name) => argv.includes(`--${name}`);
const out = argv[0];
if (!out || out.startsWith('--')) { console.error('usage: node tools/browser/landmarks.mjs <outDir> [--type lair|lookout|sites] [--country id,id] …'); process.exit(2); }
mkdirSync(out, { recursive: true });

const s = await startSession();
try {
  await s.setViewport({ w: Number(arg('w', 900)), h: Number(arg('h', 800)), dpr: 1, mobile: false });
  await s.send('Page.navigate', { url: `${s.appUrl}tools/browser/landmarks.html` });
  if (!(await s.until(() => s.ev('document.body?.dataset.ready === "1"'), 15000))) console.error('the page did not come up');
  const type = arg('type', 'lair');
  const ids = (arg('country') ?? (await s.ev('COUNTRY_IDS.join()'))).split(',').filter((id) => type !== 'lookout' || id !== 'greenwood');
  for (const country of ids) {
    const how = {
      type, country, size: Number(arg('size', 90)), turn: Number(arg('turn', 38)), angle: (Number(arg('angle', 0)) * Math.PI) / 180, up: Number(arg('up', 1.3)),
      sighted: has('sighted'), left: has('spent') ? 0 : 1, motion: !has('still'), lord: arg('lord') ? arg('lord').split(',').map(Number) : null,
    };
    const wrong = await s.ev(`(() => { try { show(${JSON.stringify(how)}); return null; } catch (e) { return String(e.stack); } })()`);
    if (wrong) console.error(wrong);
    await s.wait(1300);
    const name = `${type}_${country}${has('sighted') ? '_sighted' : ''}${how.turn === 38 ? '' : `_t${how.turn}`}${how.angle ? `_a${arg('angle')}` : ''}${has('spent') ? '_spent' : ''}.png`;
    await s.screenshot(join(out, name));
    const f = (await s.ev("frames_()")) ?? { ms: NaN, n: 1 };
    console.log(`${name}: ${(f.ms / f.n).toFixed(1)} ms a frame`);
  }
  const errors = s.logs.filter((l) => /^EXC|^error|LOG error|WebGL/i.test(String(l)));
  if (errors.length) console.log(errors.slice(0, 6).join('\n'));
} finally {
  await s.close();
}
