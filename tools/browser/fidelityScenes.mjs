/**
 * The scenes tools/browser/fidelity.mjs draws: each a saved game, how to know it is up, and the frames to take.
 * `kind` sorts a frame for the report: `idle` (nothing touched: water, wind, weather), `pan` (a finger dragging
 * the map), `walk`. A phone upright unless a scene says otherwise, on the tier a phone starts on (Balanced).
 */
import { createWorld } from '../../src/world/world.js';
import { hexDistance, hexNeighbors } from '../../src/world/hex.js';
import { SIGHT_RADIUS } from '../../src/world/mapMemory.js';
import { WORLD } from '../../src/data/expeditionTuning.js';
import { createGame, createTurnSystem } from '../../src/core/game.js';
import { createCombatReactions, startBattle } from '../../src/systems/battleFlow.js';
import { inSanctuaryWard, siteGuards } from '../../src/systems/enemies.js';
import { useSite } from '../../tests/helpers/interior.js';
import { sceneEvent } from '../../src/systems/sites.js';
import { insideLayout } from '../../src/systems/interior.js';
import { serializeGame } from '../../src/systems/persistence.js';
import { SAVE_KEY } from '../../src/systems/saveSlot.js';

const world = createWorld('everwake', WORLD.radius);
const pack = (game) => ({ key: SAVE_KEY, save: serializeGame(game) });

/** Out on the land at a hex, with `known` hexes round it seen before. */
function outAt(at, { known = 24, turn = null, enemies = 0 } = {}) {
  const g = createGame(world);
  g.memory.reveal(at, known);
  g.player.position = { q: at.q, r: at.r };
  g.memory.observe(at, SIGHT_RADIUS);
  g.memory.markWalked(at);
  for (const e of [...g.enemies.list]) if (hexDistance(e.position, at) <= 12) g.enemies.kill(e);
  if (enemies) for (const [i, type] of ['wolf', 'skeleton', 'boar'].slice(0, enemies).entries()) {
    const spot = [...world.cells].filter((h) => hexDistance(h, at) === 3 && world.isWalkable(h) && !g.enemies.at(h))[i * 4];
    if (spot) g.enemies.add(type, spot, undefined, { transient: true });
  }
  if (turn !== null) g.clock.turn = turn;
  return g;
}
const open = (h) => world.isWalkable(h) && !inSanctuaryWard(world, h) && !world.poiAt(h);
/** The walkable hex within `far` of the sanctuary with the most of what `like` counts near it. */
function best(far, like) {
  let got = null; let most = -1;
  for (const h of world.cells) {
    const d = hexDistance(h, world.sanctuary);
    if (d > far || d < 4 || (h.q + h.r * 3) % 4 || !open(h)) continue;
    let n = 0;
    for (const c of world.cells) if (hexDistance(c, h) <= 5 && like(world.tileAt(c).terrain)) n += 1;
    if (n > most) { most = n; got = h; }
  }
  return got;
}
const memo = (f) => { let v; return () => (v ??= f()); };
const shore = memo(() => best(26, (t) => t === 'deepWater' || t === 'shallowWater'));
const wood = memo(() => best(26, (t) => t === 'denseForest' || t === 'forest'));
const coast = memo(() => [...world.cells].filter((h) => open(h) && hexDistance(h, world.sanctuary) > 40 && hexNeighbors(h).some((n) => world.has(n) && world.tileAt(n).terrain === 'shallowWater'))[60]);

/** In at the door of a place (`type`), all of it seen. */
function within(type, n, great = false) {
  const g = createGame(world);
  const sites = world.pois.filter((p) => p.type === type && !!p.great === great && hexNeighbors(p).some((h) => world.isWalkable(h)));
  const site = sites[n % sites.length];
  for (const e of siteGuards(g, site)) g.enemies.kill(e);
  const stand = hexNeighbors(site).find((h) => world.isWalkable(h) && !g.enemies.at(h));
  g.player.position = { q: stand.q, r: stand.r };
  g.memory.observe(stand, SIGHT_RADIUS);
  g.memory.markWalked(stand);
  const went = createTurnSystem({ reactions: createCombatReactions() }).perform(g, { type: 'interact', at: { q: site.q, r: site.r } });
  if (!went.ok || !g.interior) throw new Error(`could not go into ${type} ${n}: ${went.reason ?? 'no interior'}`);
  const layout = insideLayout(g);
  for (const h of layout.cells) if (layout.isWalkable(h)) g.interior.memory.observe(h, 2);
  return g;
}

/** Back at the sanctuary with things to build and a high Wake behind (the Cairn: render/cairn/). */
function home() {
  const g = createGame(world);
  createTurnSystem({ reactions: createCombatReactions() }).perform(g, { type: 'move', to: hexNeighbors(world.sanctuary).find((h) => world.isWalkable(h)) });
  Object.assign(g.player.inventory.items, { wood: 22, stone: 12, herbs: 5 });
  g.progress.insight = 80;
  g.progress.lore = ['wrenJournal', 'companyLedger'];
  g.expedition.tally.peakWake = 89;
  return g;
}

function fight(types, turn) {
  const g = createGame(world);
  const free = (h) => world.isWalkable(h) && !g.enemies.at(h) && !inSanctuaryWard(world, h);
  const at = [...world.cells].find((h) => free(h) && hexNeighbors(h).filter(free).length >= types.length);
  g.player.position = { q: at.q, r: at.r };
  g.memory.observe(at, SIGHT_RADIUS);
  g.memory.markWalked(at);
  const spots = hexNeighbors(at).filter(free);
  const foes = types.map((type, i) => g.enemies.add(type, spots[i], undefined, { transient: true, mode: 'hunting' }));
  if (turn) g.clock.turn = turn;
  startBattle(g, foes);
  return g;
}

/** Go through a chamber's own fight option so reloading resumes a battle inside the site. */
function insideFight(type) {
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  for (const site of world.pois) {
    if (site.type !== type) continue;
    const stand = hexNeighbors(site).find((h) => world.isWalkable(h) && !inSanctuaryWard(world, h));
    if (!stand) continue;
    const g = outAt(stand, { known: SIGHT_RADIUS });
    for (const e of siteGuards(g, site)) g.enemies.kill(e);
    if (!useSite(turns, g, site).ok || !g.scene) continue;
    const option = sceneEvent(g).options.findIndex((o) => !o.requires && o.outcomes.length === 1 && o.outcomes[0].effects.some((e) => 'battle' in e));
    if (option >= 0 && turns.perform(g, { type: 'eventChoose', option }).ok && g.battle) return pack(g);
  }
  throw new Error(`could not find a fight inside a ${type}`);
}

const UP = `!document.querySelector('dialog[open]') && !!document.querySelector('canvas.gl-layer')`;
const FIGHT = `!!document.getElementById('battle-dialog')?.open`;
const INSIDE = `String(document.getElementById('player-status')?.textContent ?? '').startsWith('Inside ') && document.getElementById('cave-veil')?.hidden !== false`;
const idle = (n, ms = 50) => Array.from({ length: n }, () => ({ ms }));
// Apply a burst of button presses in one browser task. A repaint halfway
// through zooming can leave different ground in the padded shadow map.
const press = (id, times) => (s) => s.ev(`(() => {
  const button = document.getElementById('${id}');
  for (let i = 0; i < ${times}; i++) button.click();
  return 1;
})()`);
/** A finger dragging the map in a wobbly loop, through the page's own pointer events. */
const drag = (n, w = 390, h = 844) => {
  const at = (i) => ({ x: w / 2 + Math.sin(i / 4) * w * 0.28, y: h * 0.45 + Math.cos(i / 4) * h * 0.1 });
  const send = (type, i) => (s) => s.ev(`(() => { const c = document.getElementById('world-canvas'); c.setPointerCapture = () => {}; const p = ${JSON.stringify(at(i))};
    c.dispatchEvent(new PointerEvent('${type}', { pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, clientX: p.x, clientY: p.y, buttons: ${type === 'pointerup' ? 0 : 1}, button: ${type === 'pointermove' ? -1 : 0} })); return 1; })()`);
  return [{ do: send('pointerdown', 0), ms: 16, kind: 'pan' }, ...Array.from({ length: n }, (_, i) => ({ do: send('pointermove', i + 1), ms: 16, kind: 'pan' })), { do: send('pointerup', n), ms: 16, kind: 'pan' }];
};
/** Two taps on the map `dx`, `dy` from the wanderer (the first plans the way, the second sets out), then `n` frames of the walk. */
const walk = (dx, dy, n) => {
  const tap = (s) => s.ev(`(() => { const c = document.getElementById('world-canvas'); c.setPointerCapture = () => {}; const r = c.getBoundingClientRect();
    for (const type of ['pointerdown', 'pointerup']) c.dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, clientX: r.left + r.width / 2 + ${dx}, clientY: r.top + r.height / 2 + ${dy}, buttons: type === 'pointerup' ? 0 : 1, button: 0 })); return 1; })()`);
  return [{ do: press('recenter', 1), ms: 500, kind: 'walk' }, { ms: 500, kind: 'walk' }, { do: tap, ms: 400, kind: 'walk' }, { do: tap, ms: 32, kind: 'walk' }, ...Array.from({ length: n }, () => ({ ms: 32, kind: 'walk' }))];
};


const basic = (kind) => (s) => s.ev(`(document.querySelector('#battle-dialog button[data-key="basic${kind}"], #battle-dialog button[data-key="${kind}"]')?.click(), 1)`);
const openingAttack = () => [
  { ms: 1500 }, ...idle(3),
  { kind: 'attack', do: async (s) => {
    await basic('attack')(s);
    if (!await s.ev(`!!document.querySelector('#battle-bar .battle-act--attack[data-taken]')`)) throw new Error('Opening attack did not land');
  } },
  ...Array.from({ length: 24 }, () => ({ ms: 32, kind: 'attack' })),
];
const tier = (t) => (s) => s.ev(`(document.querySelector('button[data-quality="${t}"]').click(), 1)`);
const lose = (on) => async (s) => { await s.ev(`(() => { const c = document.querySelector('canvas.gl-layer'); const gl = c.getContext('webgl2'); window.__lose ??= gl.getExtension('WEBGL_lose_context'); __lose.${on ? 'loseContext' : 'restoreContext'}(); return 1; })()`); await s.wait(600); };
const phone = 'quality=balanced';
export const SCENES = {
  shore: { about: 'by the water, clear day: idle, a drag, a step', save: () => pack(outAt(shore(), { enemies: 3 })), query: `${phone}&weather=clear`, ready: UP, frames: [...idle(8), ...drag(16), ...idle(3), ...walk(75, -70, 34), ...idle(3)] },
  wood: { about: 'in dense forest, clear: idle, a drag', save: () => pack(outAt(wood(), { enemies: 2 })), query: `${phone}&weather=clear`, ready: UP, frames: [...idle(6), ...drag(12), ...idle(3)] },
  far: { about: 'drawn right back over known land', save: () => pack(outAt(shore(), { known: 40 })), query: `${phone}&weather=clear`, ready: UP, before: press('zoom-out', 20), frames: [...idle(5), ...drag(10), ...idle(2)] },
  near: { about: 'drawn right in', save: () => pack(outAt(shore())), query: `${phone}&weather=clear`, ready: UP, before: press('zoom-in', 20), frames: [...idle(5), ...drag(8), ...idle(2)] },
  turned: { about: 'the map turned two sixths', save: () => pack(outAt(wood())), query: `${phone}&weather=clear`, ready: UP, frames: [{ do: press('turn-right', 2), ms: 50 }, ...idle(20, 50), ...drag(6), ...idle(2)] },
  storm: { about: 'a storm by the sea, at night', save: () => pack(outAt(coast(), { turn: 150 })), query: `${phone}&weather=storm`, ready: UP, frames: [...idle(12, 70), ...drag(8), ...idle(3)] },
  fog: { about: 'fog over the wood', save: () => pack(outAt(wood(), { turn: 60 })), query: `${phone}&weather=fog`, ready: UP, frames: [...idle(8, 70), ...drag(4)] },
  high: { about: 'by the water on High', save: () => pack(outAt(shore(), { enemies: 3 })), query: 'quality=high&weather=rain', ready: UP, frames: [...idle(14, 34), ...drag(8), ...idle(8, 34)] },
  low: { about: 'in the wood on Low', save: () => pack(outAt(wood())), query: 'quality=low&weather=rain', ready: UP, frames: [...idle(5, 70), ...drag(6)] },
  cave: { about: 'inside a cave', save: () => pack(within('cave', 1)), query: phone, ready: INSIDE, frames: [...idle(10), ...drag(8), ...idle(3)] },
  ruin: { about: 'inside a great ruin', save: () => pack(within('ruins', 2, true)), query: phone, ready: INSIDE, frames: [...idle(10), ...drag(8), ...idle(3)] },
  cavefight: { about: 'an attack in a cave', save: () => insideFight('cave'), query: phone, ready: FIGHT, frames: openingAttack() },
  ruinfight: { about: 'an attack in a ruin', save: () => insideFight('ruins'), query: phone, ready: FIGHT, frames: openingAttack() },
  battle: { about: 'a fight with three', save: () => pack(fight(['skeleton', 'boar', 'wolf'])), query: phone, ready: FIGHT, frames: [{ ms: 1500 }, ...idle(14, 50)] },
  cairn: { about: 'the sanctuary in the round', save: () => pack(home()), query: phone, ready: UP,
    before: async (s) => { await s.ev(`(document.querySelector('#context-actions button.hud-button--return').click(), 1)`); if (!(await s.until(() => s.ev(`!!document.querySelector('#sanctuary-dialog[open][data-cairn]')`), 40000, 200))) throw new Error('the Cairn did not come up'); },
    frames: [{ ms: 2000 }, { ms: 2000 }, ...idle(12, 50)] },
  // What can go wrong when less is drawn: something left stale.
  stair: { about: 'the fight at the stair', save: () => pack(fight(['stairWarden'])), query: phone, ready: FIGHT, frames: [{ ms: 400 }, ...idle(6, 50), { ms: 4000 }, ...idle(6, 50), { do: basic('attack'), ms: 50 }, ...idle(16, 60)] },
  kill: { about: 'a foe felled, one left; then on', save: () => { const g = createGame(world); const at = wood(); g.player.position = { q: at.q, r: at.r }; g.memory.observe(at, SIGHT_RADIUS); g.memory.markWalked(at);
      const spots = hexNeighbors(at).filter((h) => world.isWalkable(h) && !g.enemies.at(h)); const foes = ['wolf', 'boar'].map((t, i) => g.enemies.add(t, spots[i], undefined, { transient: true, mode: 'hunting' })); foes[0].health = 1; foes[1].health = 1; startBattle(g, foes); return pack(g); },
    query: phone, ready: FIGHT, frames: [{ ms: 1500 }, ...idle(2), { do: basic('attack'), ms: 50 }, ...idle(24, 60), { do: basic('endTurn'), ms: 50 }, ...idle(20, 80), { do: basic('attack'), ms: 50 }, ...idle(40, 80)] },
  sun: { about: 'turns pass: the sun moves', save: () => pack(outAt(wood(), { enemies: 2, turn: 40 })), query: `${phone}&weather=clear`, ready: UP, frames: [...idle(2), { do: press('wait-button', 1), ms: 50 }, ...idle(6), { do: press('wait-button', 2), ms: 50 }, ...idle(12), ...drag(4), ...idle(2)] },
  tiers: { about: 'the graphics changed in mid-scene', save: () => pack(outAt(shore(), { enemies: 2 })), query: `${phone}&weather=rain`, ready: UP, frames: [...idle(2), { do: tier('high') }, ...idle(8), { do: tier('low') }, ...idle(4), ...drag(3), { do: tier('balanced') }, ...idle(4), ...drag(3)] },
  restore: { about: 'the context lost and given back', save: () => pack(outAt(wood(), { enemies: 1 })), query: `${phone}&weather=clear`, ready: UP, frames: [...idle(2), { do: lose(true) }, { do: lose(false) }, ...idle(4), ...drag(4), ...idle(2)] },
  zoom: { about: 'zoomed, turned, dragged', save: () => pack(outAt(coast(), { enemies: 2 })), query: `${phone}&weather=clear`, ready: UP, frames: [...idle(2), { do: press('zoom-in', 1) }, ...idle(3), { do: press('turn-left', 1) }, ...idle(14), ...drag(16), { do: press('zoom-out', 4) }, ...idle(3), ...drag(16), ...idle(3)] },
  inwalk: { about: 'a walk in a ruin', save: () => pack(within('ruins', 1)), query: phone, ready: INSIDE, frames: [...idle(3), ...walk(0, -60, 20), ...idle(3)] },
};
