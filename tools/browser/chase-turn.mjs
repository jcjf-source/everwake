/**
 * Films hunted turns, a frame at a time under virtual time, to check the order they are shown in
 * (render/chase.js): the wanderer moves and lands, THEN the Hound makes its move.
 *
 *   node tools/browser/chase-turn.mjs <out-dir> [--every 40] [--gap 2] [--chase <ms>|off] [--only step|walk|fight|taps]
 *
 * A Hound is put `gap` hexes behind the wanderer on a straight run of open ground, hunting (in Node,
 * with the real modules; the save is continued in the page, as hound-walk.mjs). Four scenes, each
 * from a fresh page at 390x844: `step` (one step by hand), `walk` (a route of four hexes), `taps`
 * (three steps tapped quickly) and `fight` (the Hound one hex behind; a step, then Wait while it is beside you: the
 * fight must open only after its move is shown). Writes <out-dir>/<scene>-NNN.png (the map, cropped
 * round the two) and, with ffmpeg, <out-dir>/<scene>-sheet.png; prints where the page says the
 * wanderer is and whether the battle is open at each frame. Nothing is read back from WebGL: LOOK
 * at the sheets. Set EVERWAKE_PORT to run beside another check.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { startSession, REPO, VIEWPORTS } from './cdp.mjs';

const args = process.argv.slice(2);
const flag = (name, d) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : d; };
const outDir = args[0];
if (!outDir) throw new Error('usage: chase-turn.mjs <out-dir> [--every ms] [--gap hexes] [--chase ms|off] [--only scene]');
const every = Number(flag('every', 40));
const gap = Number(flag('gap', 2));
const chase = flag('chase', null);
const only = flag('only', null);

const imp = (p) => import(pathToFileURL(join(REPO, p)).href);
const C = await imp('src/render/camera.js');
const T = await imp('src/render/tiltView.js');
const { hexToScreen } = await imp('src/render/gridView.js');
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
const VP = VIEWPORTS.find((v) => v.name.startsWith('phone-390'));

/** A game with the Hound `gap` hexes west of the wanderer on a straight run of open ground, hunting. */
function prepare(gap) {
  const game = createGame(world);
  const free = (h) => world.has(h) && world.isWalkable(h) && !game.enemies.at(h) && !inSanctuaryWard(world, h) && !world.poiAt(h) && (world.tileAt(h)?.moveCost ?? 1) === 1;
  const run = gap + 6;
  const quiet = (h) => game.enemies.list.every((e) => hexDistance(e.position, h) > 8);
  const start = [...world.cells].find((h) => quiet({ q: h.q + gap, r: h.r }) && Array.from({ length: run + 1 }, (_, i) => ({ q: h.q + i, r: h.r })).every(free));
  if (!start) throw new Error('no straight run of open ground in this world');
  const at = { q: start.q + gap, r: start.r };
  game.player.position = at;
  game.memory.observe(at, SIGHT_RADIUS);
  game.memory.markWalked(at);
  const hound = game.enemies.add('hound', { q: start.q, r: start.r }, undefined, { transient: true, mode: 'hunting' });
  if (game.expedition) game.expedition.hound = { id: hound.id, slain: false };
  return { game, at, hound };
}

mkdirSync(outDir, { recursive: true });
const s = await startSession();
const { ev, send } = s;
const text = (id) => ev(`document.getElementById('${id}')?.textContent.replaceAll('\\u00a0', ' ') ?? ''`);
const state = async () => ({ you: (await text('player-status')).replace('You · ', ''), battle: await ev(`!!document.getElementById('battle-dialog')?.open`) });

/** Let `ms` of virtual time pass in the page, then hold it still. */
async function pass(ms) {
  const t0 = await ev('performance.now()');
  await send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: ms });
  const end = Date.now() + 20000;
  while (Date.now() < end) {
    if ((await ev('performance.now()')) - t0 >= ms - 0.5) return;
    await new Promise((r) => setTimeout(r, 4));
  }
  throw new Error('virtual time did not pass');
}

async function shot(path, clip) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(path, Buffer.from((await send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 } })).result.data, 'base64'));
}

async function tapAt(p) {
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 0 }] });
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

/**
 * One scene: a fresh page on the prepared save; `play(ctx)` gives what to do at which frame
 * (`{ [frame]: async () => {} }`), and `frames` are filmed `every` ms apart.
 */
async function scene(name, frames, play, behind = gap) {
  if (only && only !== name) return;
  const { game, at, hound } = prepare(behind);
  await send('Emulation.setVirtualTimePolicy', { policy: 'advance' }); // (time runs as it will until the scene is set)
  await s.setViewport(VP);
  await s.openSave(SLOT.SAVE_KEY, serializeGame(game), { url: `${s.appUrl}?seed=${SEED}${chase !== null ? `&chase=${chase}` : ''}` });
  await s.until(() => ev(`!document.querySelector('dialog[open]')`), 15000);
  await s.wait(1500);
  // Where the hexes are on screen: the camera the page starts with, centred on the wanderer.
  const cam = C.centerOnHex(C.createCamera({ zoom: C.initialZoom(VP.w, VP.h), bounds: C.gridWorldBounds(WORLD.radius) }), at);
  const box = await ev(`(() => { const r = document.getElementById('world-canvas').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
  const view = T.createTiltView(cam, box.w, box.h, T.makeHeightAt(world.has, world.tileAt, game.memory), world.has);
  const on = (h) => { const p = hexToScreen(view, h); return { x: box.x + p.x, y: box.y + p.y }; };
  const east = (n) => on({ q: at.q + n, r: at.r });
  const me = on(at);
  const clip = { x: Math.max(0, Math.min(VP.w - 300, me.x - 190)), y: Math.max(0, me.y - 100), width: 300, height: 170 };
  console.log(`\n== ${name}: hound ${hound.position.q},${hound.position.r}; wanderer ${at.q},${at.r}; chase=${chase ?? 'default'}`);
  await pass(50);
  const acts = play({ east, me, at });
  const lines = [];
  for (let i = 0; i < frames; i++) {
    if (acts[i]) await acts[i]();
    await pass(every);
    await shot(join(outDir, `${name}-${String(i).padStart(3, '0')}.png`), clip);
    const st = await state();
    lines.push(`${String((i + 1) * every).padStart(5)}ms you ${st.you}${st.battle ? ' BATTLE' : ''}`);
  }
  // (One line for each change of what the page says.)
  console.log(lines.filter((l, i) => i === 0 || l.slice(7) !== lines[i - 1].slice(7)).join('\n'));
  const errors = s.logs.filter((l) => /^EXC|^error|LOG error/i.test(String(l)));
  console.log(errors.length ? `console: ${JSON.stringify(errors)}` : 'console: clean');
  s.logs.length = 0;
  const cols = 6;
  const made = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(outDir, `${name}-%03d.png`), '-vf',
    `drawtext=text='%{eif\\:(n+1)*${every}\\:d} ms':x=6:y=6:fontsize=40:fontcolor=white:box=1:boxcolor=black@0.6,scale=320:-1,tile=${cols}x${Math.ceil(frames / cols)}:padding=3`,
    '-frames:v', '1', join(outDir, `${name}-sheet.png`)]);
  if (made.status !== 0) console.log(`(no sheet: ${made.stderr})`);
  else console.log(`sheet: ${join(outDir, `${name}-sheet.png`)}`);
}

try {
  // One step by hand, east, away from the Hound.
  await scene('step', 32, ({ east }) => ({ 0: () => tapAt(east(1)) }));
  // A route of four hexes: the first tap shows it, the second walks it.
  await scene('walk', 72, ({ east }) => ({ 0: () => tapAt(east(4)), 6: () => tapAt(east(4)) }));
  // Three steps tapped quickly, each before the Hound has made the move before (the camera follows: taps are aimed a hex east of the middle).
  await scene('taps', 56, ({ east }) => ({ 0: () => tapAt(east(1)), 6: () => tapAt(east(2)), 12: () => tapAt(east(3)) }));
  // A step, then Wait before the Hound has closed: it is beside you, so the fight starts; it must open only after its move is shown.
  await scene('fight', 40, ({ east }) => ({ 0: () => tapAt(east(1)), 6: () => ev(`document.getElementById('wait-button').click()`) }), 1);
} finally {
  await s.close();
}
