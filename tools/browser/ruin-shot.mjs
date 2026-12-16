/**
 * A picture of the whole inside of a ruin, in the game itself, with all of it seen: to judge its colours and
 * what its rooms hold. Nothing is checked.
 *
 * Usage: node tools/browser/ruin-shot.mjs <out.png> [n] [small|great] [desktop|phone] [turns]
 *   n: which ruin of that size (0 the first found, 1 the next, …), so different buildings and both sets of stone
 *   can be looked at; turns: how many sixths the map is turned (0 to 5).
 *   e.g. node tools/browser/ruin-shot.mjs /tmp/ruin.png 2 great
 * Prints the ruin's name, its set of stone and what kind each room is. EVERWAKE_PORT picks the dev server's port
 * (so several can run at once). Starts headless Chrome; see cdp.mjs.
 */
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { startSession, REPO } from './cdp.mjs';

const [out, nth = '0', size = 'great', screen = 'desktop', turns = '0'] = process.argv.slice(2);
if (!out) throw new Error('usage: node tools/browser/ruin-shot.mjs <out.png> [n] [small|great] [desktop|phone] [turns]');
const imp = (p) => import(pathToFileURL(join(REPO, p)).href);
const { createWorld } = await imp('src/world/world.js');
const { hexNeighbors } = await imp('src/world/hex.js');
const { createGame, createTurnSystem } = await imp('src/core/game.js');
const { createCombatReactions } = await imp('src/systems/battleFlow.js');
const { siteGuards } = await imp('src/systems/enemies.js');
const { serializeGame } = await imp('src/systems/persistence.js');
const { insideLayout, chambersOf } = await imp('src/systems/interior.js');
const { SIGHT_RADIUS } = await imp('src/world/mapMemory.js');
const { ruinSet } = await imp('src/render/figurePlace.js');
const { ROOM_KINDS } = await imp('src/render/interiorRuins.js');
const SLOT = await imp('src/systems/saveSlot.js');
const { WORLD } = await imp('src/data/expeditionTuning.js');

const SEED = 'everwake';
const world = createWorld(SEED, WORLD.radius);
const game = createGame(world);
const ruins = world.pois.filter((p) => p.type === 'ruins' && !!p.great === (size === 'great') && hexNeighbors(p).some((h) => world.isWalkable(h)));
const ruin = ruins[Number(nth) % ruins.length];
for (const e of siteGuards(game, ruin)) game.enemies.kill(e);
const stand = hexNeighbors(ruin).find((h) => world.isWalkable(h) && !game.enemies.at(h));
game.player.position = { q: stand.q, r: stand.r };
game.memory.observe(stand, SIGHT_RADIUS);
game.memory.markWalked(stand);
const acts = createTurnSystem({ reactions: createCombatReactions() });
const went = acts.perform(game, { type: 'interact', at: { q: ruin.q, r: ruin.r } });
if (!went.ok || !game.interior) throw new Error(`could not go in: ${went.reason ?? 'no interior'}`);
// All of it seen.
const layout = insideLayout(game);
for (const h of layout.cells) if (layout.isWalkable(h)) game.interior.memory.observe(h, 2);
console.log(`${ruin.name} (${size}, ruin ${Number(nth) % ruins.length} of ${ruins.length}), built of ${ruinSet(ruin)}`);
console.log('rooms: ' + chambersOf(game).map((c) => `${c.index}:${ROOM_KINDS[c.tell]?.name ?? c.tell ?? '?'}${c.heart ? ' (heart)' : ''}`).join(', '));

const s = await startSession();
try {
  await s.setViewport(screen === 'phone' ? { w: 390, h: 844, dpr: 3, mobile: true } : { w: 1440, h: 900, dpr: 1, mobile: false });
  await s.openSave(SLOT.SAVE_KEY, serializeGame(game), { url: `${s.appUrl}?seed=${SEED}&all=1` });
  await s.until(async () => String(await s.ev(`document.getElementById('player-status')?.textContent ?? ''`)).startsWith('Inside '), 8000);
  await s.until(async () => await s.ev(`document.getElementById('cave-veil')?.hidden !== false`), 8000);
  // The picture is of the place: the HUD steps aside, the map is turned and drawn back, and the view is centred again.
  await s.ev(`(() => { const st = document.createElement('style'); st.textContent = '.hud-top, .hud-zoom, .hud-info, .hud-pack, .hud-bottom, .hud-carried, .hint, .moment-card, #turn-banner, #place-card, #selection-readout { visibility: hidden !important; }'; document.head.append(st); return true; })()`);
  const press = (id) => s.ev(`(document.getElementById('${id}')?.click(), true)`);
  for (let i = 0; i < Number(turns); i++) { await press('turn-right'); await s.wait(700); }
  for (let i = 0; i < Number(process.env.ZOOM_OUT ?? 1); i++) { await press('zoom-out'); await s.wait(250); }
  await press('recenter');
  await s.wait(1200);
  await s.screenshot(out);
  console.log(`wrote ${out}`);
} finally {
  await s.close();
}
