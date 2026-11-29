/**
 * Screenshot a battle against chosen enemies, for looking at how intents
 * read on screen.
 *
 *   node tools/browser/battle-shot.mjs out.png skeleton,boar,wolf
 *   VIEWPORT=phone-390 node tools/browser/battle-shot.mjs out.png wisp,bear
 *   node tools/browser/battle-shot.mjs out.png skeleton,boar --turns 1 --wait 1500
 *   node tools/browser/battle-shot.mjs out.png wolf --deck cinder,stoneSign,warCry
 *
 * The enemies are placed beside the player as transient ones and the
 * battle is started in Node, saved, and continued in the page. In a pack
 * each enemy starts a step further along its pattern, so the order given
 * decides which intents show. `--turns n` ends that many turns first (in
 * Node); `--wait ms` waits before the shot (default 1600: the hand is dealt
 * and the panel has settled); `--motion` leaves animations on.
 */
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { startSession, REPO, VIEWPORTS } from './cdp.mjs';

const args = process.argv.slice(2);
const flag = (name, d) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : d; };
const out = args[0];
const types = (args[1] ?? 'skeleton,boar,wolf').split(',');
const turnsFirst = Number(flag('turns', 0));
const waitMs = Number(flag('wait', 1600));
if (!out) throw new Error('usage: battle-shot.mjs out.png [enemy,enemy] [--turns n] [--wait ms] [--motion]');

const imp = (p) => import(pathToFileURL(join(REPO, p)).href);
const { createWorld } = await imp('src/world/world.js');
const { hexNeighbors } = await imp('src/world/hex.js');
const { createGame, createTurnSystem } = await imp('src/core/game.js');
const { createCombatReactions, startBattle, fromBattleAction } = await imp('src/systems/battleFlow.js');
const { inSanctuaryWard } = await imp('src/systems/enemies.js');
const { SIGHT_RADIUS } = await imp('src/world/mapMemory.js');
const { serializeGame } = await imp('src/systems/persistence.js');
const SLOT = await imp('src/systems/saveSlot.js');
const { WORLD } = await imp('src/data/expeditionTuning.js');

const SEED = 'everwake';
const world = createWorld(SEED, WORLD.radius);
const game = createGame(world);
const turns = createTurnSystem({ reactions: createCombatReactions() });

// A walkable hex outside the ward with enough free neighbours for the pack.
const free = (h) => world.isWalkable(h) && !game.enemies.at(h) && !inSanctuaryWard(world, h);
const at = [...world.cells].find((h) => free(h) && hexNeighbors(h).filter(free).length >= types.length);
game.player.position = { q: at.q, r: at.r };
game.memory.observe(at, SIGHT_RADIUS);
game.memory.markWalked(at);
const spots = hexNeighbors(at).filter(free);
const foes = types.map((type, i) => game.enemies.add(type, spots[i], undefined, { transient: true, mode: 'hunting' }));
// --deck a,b,c: techniques in the run deck (and nothing else drawn first, as far as the shuffle allows).
const deck = flag('deck', '');
if (deck) game.player.deck = { techniques: deck.split(','), honed: [], cut: { slash: 4, brace: 4 } };
startBattle(game, foes);
for (let i = 0; i < turnsFirst && game.battle; i++) turns.perform(game, fromBattleAction({ type: 'endTurn' }));

const s = await startSession();
try {
  const only = process.env.VIEWPORT ?? 'desktop-1280';
  await s.setViewport(VIEWPORTS.find((v) => v.name.includes(only)));
  if (!args.includes('--motion')) await s.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const until = async (f, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await f()) return true; await s.wait(100); } return false; };
  await s.send('Page.navigate', { url: s.appUrl });
  await until(() => s.ev(`!!document.getElementById('seed-text')?.textContent`));
  await s.ev(`localStorage.setItem(${JSON.stringify(SLOT.SAVE_KEY)}, ${JSON.stringify(JSON.stringify(serializeGame(game)))})`);
  await s.send('Page.navigate', { url: `${s.appUrl}?seed=${SEED}` });
  await until(() => s.ev(`!!document.getElementById('seed-text')?.textContent`));
  await until(() => s.ev(`!!document.querySelector('dialog[open]')`));
  if (await s.ev(`document.getElementById('start-dialog').open`)) {
    const r = await s.ev(`(() => { const b = document.getElementById('start-continue').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
    await s.mouse('mouseMoved', r.x, r.y, { button: 'none' });
    await s.mouse('mousePressed', r.x, r.y, { clickCount: 1 });
    await s.mouse('mouseReleased', r.x, r.y, { clickCount: 1 });
  }
  const open = await until(() => s.ev(`document.getElementById('battle-dialog').open`));
  if (!open) throw new Error('the battle scene did not open');
  await s.wait(waitMs);
  await s.screenshot(out);
  const errs = s.logs.filter((l) => /EXC|error/i.test(l));
  console.log(errs.length ? `console: ${errs.join(' | ')}` : `wrote ${out}`);
} finally {
  await s.close();
}
