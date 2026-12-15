/**
 * Pictures of the open land, to judge how its countries differ: the
 * wanderer stands at chosen places with the ground round each already seen,
 * and each is photographed from the game itself. Nothing is checked.
 *
 *   node tools/browser/wilds.mjs <outDir> [--seed everwake] [--per 2] [--tiers inner,mid,deep] [--reveal 13]
 *        [--at q,r;q,r] [--near ruins|fort|…] [--zoom -2] [--phone] [--map] [--wake 60] [--country id,id] [--turn 38]
 *        [--query weather=storm&quality=low] [--still]
 *
 * `--per`: places per tier (spread by a seeded hash). `--at`: these hexes
 * instead. `--near`: places beside a site of that kind. `--country`: one place
 * in each of these countries (data/countries.js), `all` for every one.
 * `--turn`: the clock's turn, for the light of the day (render/dayLight.js: 0 dawn, 38 afternoon, 66 night).
 * `--query`: more for the address (docs/TECHNICAL.md). `--still`: as a player who asked for less motion sees it.
 * `--zoom`: wheel notches, in or (negative) out. `--map`: also the Map
 * dialog with the whole world known. Prints where each picture was taken.
 *
 * Starts its own dev server and headless Chrome (see cdp.mjs).
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { startSession, REPO } from './cdp.mjs';

const imp = (p) => import(pathToFileURL(join(REPO, p)).href);
const { createWorld, floodWalkable } = await imp('src/world/world.js');
const { WORLD, TIERS } = await imp('src/data/expeditionTuning.js');
const { createGame } = await imp('src/core/game.js');
const { serializeGame } = await imp('src/systems/persistence.js');
const { hexDistance, hexNeighbors, hexesInRange } = await imp('src/world/hex.js');
const { tierIndexOf } = await imp('src/world/tiers.js');
const { SIGHT_RADIUS } = await imp('src/world/mapMemory.js');
const { hashInts } = await imp('src/core/rng.js');
const SLOT = await imp('src/systems/saveSlot.js');

const argv = process.argv.slice(2);
const arg = (name, fallback) => { const i = argv.indexOf(`--${name}`); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : fallback; };
const has = (name) => argv.includes(`--${name}`);
const outDir = argv[0];
if (!outDir || outDir.startsWith('--')) { console.error('usage: node tools/browser/wilds.mjs <outDir> [--per 2] [--at q,r;q,r] [--near kind] [--country id] [--zoom n] [--map]'); process.exit(2); }
mkdirSync(outDir, { recursive: true });

const SEED = arg('seed', 'everwake');
const world = createWorld(SEED, WORLD.radius);
const reach = floodWalkable(world.sanctuary, world.isWalkable).filter((h) => !world.poiAt(h) && !/Water/.test(world.tileAt(h).terrain));
const order = (list) => [...list].sort((a, b) => hashInts(7, a.q, a.r) - hashInts(7, b.q, b.r));

/** Where to stand: `{ name, q, r }`. */
function places() {
  if (arg('at')) return arg('at').split(';').map((t) => { const [q, r] = t.split(',').map(Number); return { name: `at_${q}_${r}`, q, r }; });
  const per = Number(arg('per', 2));
  const tiers = arg('tiers', 'inner,mid,deep').split(',');
  const out = [];
  if (arg('country')) {
    const ids = arg('country') === 'all' ? [...new Set(reach.map((h) => world.tileAt(h).country))] : arg('country').split(',');
    for (const id of ids) {
      // Well inside the country: every hex within 4 is its own.
      const inside = order(reach.filter((h) => world.tileAt(h).country === id))
        .filter((h) => hexesInRange(h, 4).every((x) => world.tileAt(x)?.country === id));
      for (const h of inside.slice(0, per)) out.push({ name: `${id}_${h.q}_${h.r}`, ...h });
    }
    return out;
  }
  for (const id of tiers) {
    const i = TIERS.findIndex((t) => t.id === id);
    let list = reach.filter((h) => tierIndexOf(world, h) === i && hexDistance(h, world.sanctuary) > TIERS[i].from + 5);
    if (arg('near')) list = list.filter((h) => hexNeighbors(h).some((n) => world.poiAt(n)?.type === arg('near')));
    const taken = [];
    for (const h of order(list)) {
      if (taken.length >= per) break;
      if (taken.some((o) => hexDistance(o, h) < 20)) continue;
      taken.push(h);
      out.push({ name: `${id}_${h.q}_${h.r}`, q: h.q, r: h.r });
    }
  }
  return out;
}

function saveAt(at, reveal) {
  const game = createGame(world);
  game.player.position = { q: at.q, r: at.r };
  for (const h of hexesInRange(at, reveal)) if (world.has(h) && world.isWalkable(h)) game.memory.observe(h, SIGHT_RADIUS);
  game.memory.observe(at, SIGHT_RADIUS);
  game.memory.markWalked(at);
  if (arg('wake') && game.expedition) game.expedition.wake = Number(arg('wake'));
  if (arg('turn')) game.clock.turn = Number(arg('turn'));
  return serializeGame(game, { savedAt: 'wilds' });
}

const vp = has('phone') ? { w: 390, h: 844, dpr: 3, mobile: true } : { w: 1440, h: 900, dpr: 1, mobile: false };
const s = await startSession();
try {
  await s.setViewport(vp);
  const url = `${s.appUrl}?seed=${SEED}&all=1${arg('query') ? `&${arg('query')}` : ''}`;
  if (has('still')) await s.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  for (const p of places()) {
    await s.openSave(SLOT.SAVE_KEY, saveAt(p, Number(arg('reveal', 13))), { url });
    await s.wait(900);
    const notches = Number(arg('zoom', 0));
    for (let i = 0; i < Math.abs(notches); i++) {
      await s.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: vp.w / 2, y: vp.h / 2, deltaX: 0, deltaY: notches < 0 ? 120 : -120 });
      await s.frame();
    }
    await s.wait(1600);
    await s.screenshot(join(outDir, `${p.name}.png`));
    const t = world.tileAt(p);
    console.log(`${p.name}: ${t.terrain}${t.country ? ` in ${t.country}` : ''}, ${hexDistance(p, world.sanctuary)} from the sanctuary`);
  }
  if (has('map')) {
    const save = saveAt(world.sanctuary, 400);
    await s.openSave(SLOT.SAVE_KEY, save, { url });
    await s.wait(500);
    await s.ev(`document.getElementById('map-button')?.click()`);
    await s.wait(1500);
    await s.screenshot(join(outDir, 'map.png'));
  }
  const errors = s.logs.filter((l) => /^EXC|^error|LOG error/i.test(String(l)));
  if (errors.length) console.log('console errors:\n' + errors.slice(0, 8).join('\n'));
} finally {
  await s.close();
}
