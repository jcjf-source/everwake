/**
 * Watches the Hound walk: puts one a few hexes off on the map, hunting, has the
 * wanderer walk away from it, and takes a run of screenshots while both move.
 *
 *   node tools/browser/hound-walk.mjs <out-dir> [--frames 14] [--every 110] [--gap 4] [--zoom 0]
 *
 * Writes <out-dir>/hound-walk-00.png … and prints, for each, where the page has the Hound
 * (nothing is read back from WebGL: look at the pictures). Motion is left on. The Hound is
 * placed in Node as a transient enemy and the save continued in the page (as battle-shot.mjs).
 * Starts its own dev server and headless Chrome; see cdp.mjs.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { startSession, REPO, VIEWPORTS } from './cdp.mjs';

const args = process.argv.slice(2);
const flag = (name, d) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : d; };
const outDir = args[0];
if (!outDir) throw new Error('usage: hound-walk.mjs <out-dir> [--frames n] [--every ms] [--gap hexes] [--zoom clicks]');
const frames = Number(flag('frames', 14));
const every = Number(flag('every', 110));
const gap = Number(flag('gap', 4));
const zoom = Number(flag('zoom', 0));

const imp = (p) => import(pathToFileURL(join(REPO, p)).href);
const { createWorld } = await imp('src/world/world.js');
const { hexDistance } = await imp('src/world/hex.js');
const { createGame } = await imp('src/core/game.js');
const { inSanctuaryWard } = await imp('src/systems/enemies.js');
const { SIGHT_RADIUS } = await imp('src/world/mapMemory.js');
const { serializeGame } = await imp('src/systems/persistence.js');
const SLOT = await imp('src/systems/saveSlot.js');
const { WORLD } = await imp('src/data/expeditionTuning.js');

const SEED = 'everwake';
const world = createWorld(SEED, WORLD.radius);
const game = createGame(world);

// A straight run of open ground along q, outside the ward: the Hound at one end, the wanderer `gap` hexes on, room to walk beyond.
const free = (h) => world.has(h) && world.isWalkable(h) && !game.enemies.at(h) && !inSanctuaryWard(world, h) && !world.poiAt(h) && (world.tileAt(h)?.moveCost ?? 1) === 1;
const run = gap + 4;
const quiet = (h) => game.enemies.list.every((e) => hexDistance(e.position, h) > 7); // nothing else about, to start a fight
const start = [...world.cells].find((h) => quiet({ q: h.q + gap, r: h.r }) && Array.from({ length: run + 1 }, (_, i) => ({ q: h.q + i, r: h.r })).every(free));
if (!start) throw new Error('no straight run of open ground in this world');
const at = { q: start.q + gap, r: start.r };
game.player.position = at;
game.memory.observe(at, SIGHT_RADIUS);
game.memory.markWalked(at);
const hound = game.enemies.add('hound', { q: start.q, r: start.r }, undefined, { transient: true, mode: 'hunting' });
console.log(`hound at ${hound.position.q},${hound.position.r}; wanderer at ${at.q},${at.r} (${hexDistance(hound.position, at)} off)`);

mkdirSync(outDir, { recursive: true });
const s = await startSession();
try {
  await s.setViewport(VIEWPORTS.find((v) => v.name.includes(process.env.VIEWPORT ?? 'desktop-1280')));
  await s.openSave(SLOT.SAVE_KEY, serializeGame(game), { url: `${s.appUrl}?seed=${SEED}` });
  await s.until(() => s.ev(`!document.querySelector('dialog[open]')`), 15000);
  await s.wait(1200);
  const box = await s.ev(`(() => { const r = document.getElementById('world-canvas').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; })()`);
  for (let i = 0; i < zoom; i++) { await s.mouse('mouseWheel', box.x, box.y, { deltaX: 0, deltaY: -240 }); await s.wait(250); }
  await s.wait(400);
  await s.screenshot(join(outDir, 'hound-walk-before.png'));
  // The wanderer walks on along the run, away from the Hound (to the right on an unturned map): a click three hexes or so on.
  // (The first click shows the route, the second walks it.)
  await s.mouse('mouseMoved', box.x + box.w * 0.22, box.y, { button: 'none' });
  for (let i = 0; i < 2; i++) {
    await s.mouse('mousePressed', box.x + box.w * 0.22, box.y, { clickCount: 1 });
    await s.mouse('mouseReleased', box.x + box.w * 0.22, box.y, { clickCount: 1 });
    await s.wait(i === 0 ? 350 : 0);
  }
  for (let i = 0; i < frames; i++) {
    await s.wait(every);
    await s.screenshot(join(outDir, `hound-walk-${String(i).padStart(2, '0')}.png`));
  }
  await s.wait(1500);
  await s.screenshot(join(outDir, 'hound-walk-after.png'));
  const errors = s.logs.filter((l) => /^EXC|error/i.test(String(l)));
  if (errors.length) console.log('console:', errors);
  console.log(`wrote ${frames + 2} pictures to ${outDir}`);
} finally {
  await s.close();
}
