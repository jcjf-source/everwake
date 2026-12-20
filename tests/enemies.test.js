import { test } from 'node:test';
import { GUARD, SITE_GUARDS, GUARD_FROM, validateSiteGuards } from '../src/data/guards.js';
import { tierOf as tierOfHex } from '../src/world/tiers.js';
import assert from 'node:assert/strict';
import { hex, hexDistance, hexEquals, hexKey, hexNeighbors } from '../src/world/hex.js';
import { tierDefOf } from '../src/world/tiers.js';
import { rankedHealth } from '../src/data/elites.js';
import { WORLD } from '../src/data/expeditionTuning.js';
import { ENEMY_TYPES, ENEMY_TYPE_IDS, ownNumbers, validateEnemyType } from '../src/data/enemies.js';
import { PACK } from '../src/data/encounters.js';
import { TERRAIN } from '../src/data/terrain.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { createWorld } from '../src/world/world.js';
import { placeEnemies, CLEARANCE, ENEMY_LAYOUT_VERSION } from '../src/world/enemyPlacement.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { COUNTRY_ENEMY_DEFS } from '../src/data/enemies/countryTypes.js';
import { countryDef } from '../src/data/countries.js';
import { createTravel } from '../src/systems/travel.js';
import {
  createEnemies, createEnemyReaction, enemyIntent, SANCTUARY_WARD, shiesFrom, attackOptions, checkAttack,
} from '../src/systems/enemies.js';
import { threatOf } from '../src/systems/threat.js';
import { contextOptions, buttonFor, actionFor } from '../src/ui/contextActions.js';
import { decideTap } from '../src/ui/moveIntent.js';
import { planRoute } from '../src/systems/movement.js';
import * as enemyText from '../src/ui/enemyText.js';
import { describeEvent } from '../src/ui/clockText.js';
import { asciiGame } from './helpers/asciiMap.js';

// A wide open field. S (the sanctuary and start) sits at the west end.
const FIELD = [
  '. . . . . . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . . . . . .',
  'S . . . . . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . . . . . .',
];

/** A game on `rows` with the enemy reaction registered. */
function setup(rows = FIELD) {
  const { game, world, marks } = asciiGame(rows);
  const turns = createTurnSystem({ reactions: [createEnemyReaction()] });
  // Badly hurt, so no beast reads "beneath you" and each hunts as its kind does (the wary ones have their own tests below).
  game.player.health = 3;
  return { game, world, marks, turns };
}

/** Put the player on `h` (outside the pipeline: test setup only). */
function place(game, h) {
  game.player.position = { q: h.q, r: h.r };
  game.memory.observe(h, SIGHT_RADIUS);
}

/** The countries' own beasts and lords, which live in no other. */
const COUNTRY_TYPES = COUNTRY_ENEMY_DEFS.map((d) => d.id);

const move = (turns, game, to) => turns.perform(game, { type: 'move', to });
const wait = (turns, game) => turns.perform(game, { type: 'wait' });
const types = (result) => result.events.map((e) => e.type);

// ---------------------------------------------------------------- data

test('every enemy archetype is valid, and they are distinguishable', () => {
  assert.deepEqual([...ENEMY_TYPE_IDS], ['wolf', 'boar', 'skeleton', 'adder', 'crows', 'bear', 'wisp', 'husk', 'hound', 'stoneKeeper', 'thornKeeper', 'ironKeeper', 'stairWarden', ...COUNTRY_TYPES]);
  for (const id of ENEMY_TYPE_IDS) assert.deepEqual(validateEnemyType(ENEMY_TYPES[id], SIGHT_RADIUS), [], id);
  const sig = (d) => JSON.stringify([d.health, d.attack, d.defense, d.detectRange, d.leashRange, d.moveEvery, d.charge ?? 0, d.territory ?? 0]);
  assert.equal(new Set(ENEMY_TYPE_IDS.map((id) => sig(ENEMY_TYPES[id]))).size, ENEMY_TYPE_IDS.length, 'distinct stats');
  // W10: the Hound is the strongest thing that walks the map, never placed on it, and the only hunter.
  // (A wisp's one blast is heavier, but it is put out long before the Hound would be. A guardian stands apart.)
  // (So do the keepers of the stair's seals: each holds a keep and walks nowhere. And the warden husk, which never
  // roams and is far stronger than any beast: alone it is worth two of them. And the lords of the countries.)
  const roaming = ENEMY_TYPE_IDS.filter((id) => !ENEMY_TYPES[id].guardian && !ENEMY_TYPES[id].keeper && !ENEMY_TYPES[id].lord && id !== 'husk');
  const husk = ENEMY_TYPES.husk;
  assert.deepEqual(husk.habitat, {}, 'a husk never roams');
  for (const id of ['wolf', 'boar', 'skeleton', 'adder', 'crows', 'bear']) {
    assert.ok(husk.health > ENEMY_TYPES[id].health && husk.attack > ENEMY_TYPES[id].attack, `a husk is stronger than a ${id}`);
  }
  assert.ok(roaming.every((id) => id === 'hound' || id === 'wisp' || ENEMY_TYPES.hound.attack > ENEMY_TYPES[id].attack));
  assert.ok(roaming.every((id) => id === 'hound' || ENEMY_TYPES.hound.health > ENEMY_TYPES[id].health));
  assert.deepEqual(ENEMY_TYPES.hound.habitat, {});
  assert.deepEqual(ENEMY_TYPE_IDS.filter((id) => ENEMY_TYPES[id].hunter), ['hound']);
  assert.ok(ENEMY_TYPES.boar.attack > ENEMY_TYPES.wolf.attack, 'boars hit hardest');
  assert.ok(ENEMY_TYPES.boar.charge, 'boars charge');
  assert.equal(ENEMY_TYPES.skeleton.moveEvery, 2, 'skeletons are slow');
  assert.ok(ENEMY_TYPES.skeleton.leashRange > ENEMY_TYPES.wolf.leashRange, 'skeletons are persistent');
  assert.ok(ENEMY_TYPES.wolf.detectRange > ENEMY_TYPES.boar.detectRange, 'wolves notice from farther');
});

test('the validator rejects bad archetypes', () => {
  const bad = { ...ENEMY_TYPES.wolf, detectRange: 6, leashRange: 3, moveEvery: 0, habitat: { forest: 2 } };
  const problems = validateEnemyType(bad, 4);
  assert.ok(problems.some((p) => p.includes('sight')));
  assert.ok(problems.some((p) => p.includes('leashRange')));
  assert.ok(problems.some((p) => p.includes('moveEvery')));
  assert.ok(problems.some((p) => p.includes('habitat')));
});

// ---------------------------------------------------------------- placement

const SEEDS = ['everwake', 'shore-42', 'shrine-64', 'island-133', 'a', 'b', 'c', 'd'];
const worlds = new Map();
const worldOf = (seed) => { if (!worlds.has(seed)) worlds.set(seed, createWorld(seed, 40)); return worlds.get(seed); };

test('spawns are deterministic, on dry walkable land, apart, and clear of the sanctuary', () => {
  const again = createWorld('everwake', 40).enemySpawns;
  assert.deepEqual(again, worldOf('everwake').enemySpawns);
  const seen = new Set();
  for (const seed of SEEDS) {
    const w = worldOf(seed);
    assert.ok(w.enemySpawns.length >= 20 && w.enemySpawns.length <= 90, `${seed}: ${w.enemySpawns.length} enemies`);
    const keys = new Set();
    w.enemySpawns.forEach((e, i) => {
      assert.equal(e.id, i);
      seen.add(e.type);
      const t = w.tileAt(e);
      assert.ok(TERRAIN[t.terrain].walkable && t.terrain !== 'shallowWater', `${seed} ${hexKey(e)} on ${t.terrain}`);
      assert.equal(w.poiAt(e), null, 'never on a POI');
      // A site's guard notices nothing, so it may stand nearer the sanctuary than anything that roams.
      if (e.site) assert.ok(hexDistance(e, w.sanctuary) >= GUARD_FROM, 'a guard, clear of the sanctuary');
      else {
        assert.ok(hexDistance(e, w.sanctuary) >= CLEARANCE, 'clear of the sanctuary');
        assert.ok(hexDistance(e, w.sanctuary) > Math.max(...ENEMY_TYPE_IDS.map((id) => ENEMY_TYPES[id].detectRange)) + 1);
      }
      keys.add(hexKey(e));
    });
    assert.equal(keys.size, w.enemySpawns.length, 'one enemy per hex');
  }
  // Bears, wisps and warden husks keep to the Mid Wilds and beyond, so these small maps may hold none.
  // (Nor, perhaps, a country's own beast or lord, nor a keeper of the stair's seals: each holds a great ruin of the Mid Wilds or beyond.)
  assert.deepEqual([...seen].filter((t) => !['bear', 'wisp', 'husk'].includes(t) && !ENEMY_TYPES[t].keeper && !COUNTRY_TYPES.includes(t)).sort(), ['adder', 'boar', 'crows', 'skeleton', 'wolf']);
});

test('beasts live in their habitat, and guards stand beside the sites they hold', () => {
  assert.deepEqual(validateSiteGuards(), []);
  let guards = 0;
  let ruins = 0;
  const kinds = new Set();
  const free = new Set();
  for (const seed of SEEDS) {
    const w = worldOf(seed);
    const held = new Set();
    for (const e of w.enemySpawns) {
      if (e.site) {
        // A guard: beside its site, of a type its kind and tier can be held by, one to a site.
        const site = w.poiAt(e.site);
        assert.ok(site && hexDistance(e, e.site) === 1, `${seed}: ${e.type} ${hexKey(e)} beside its site`);
        // (A lair is held by the lord of its country, and by nothing else.)
        const own = countryDef(w.countryAt(site));
        if (site.type === 'lair') { assert.equal(e.type, own.lord); continue; }
        assert.ok(!ENEMY_TYPES[e.type].lord, 'a lord holds only its lair');
        const table = SITE_GUARDS[site.type];
        assert.ok(table, `${seed}: a ${site.type} is never held`);
        // (A keeper of the stair's seals holds a great ruin in place of the guard drawn for it: tests/keepers.test.js.)
        if (ENEMY_TYPES[e.type].keeper) assert.ok(site.great, `${seed}: ${e.type} holds a great ruin`);
        else assert.ok(e.type === own?.beast || table.who[tierOfHex(w, site)].some(([, x]) => x.type === e.type), `${seed}: ${e.type} holds a ${site.type}`);
        assert.ok(!held.has(hexKey(e.site)), 'one guard to a site');
        held.add(hexKey(e.site));
        kinds.add(site.type);
      } else {
        assert.ok((ENEMY_TYPES[e.type].habitat[w.tileAt(e).terrain] ?? 0) > 0, `${seed}: ${e.type} on ${w.tileAt(e).terrain}`);
        assert.ok(hexDistance(e, w.sanctuary) >= (ENEMY_TYPES[e.type].from ?? 0), `${seed}: ${e.type} too near the sanctuary`);
      }
    }
    guards += w.enemySpawns.filter((e) => e.site && w.poiAt(e.site).type === 'ruins').length;
    ruins += w.pois.filter((p) => p.type === 'ruins' && hexDistance(p, w.sanctuary) > CLEARANCE).length;
    // Every kind of site that can be held has free ones too (somewhere: a great ruin is always held).
    for (const p of w.pois) if (SITE_GUARDS[p.type] && !held.has(hexKey(p))) free.add(p.type);
  }
  assert.ok(guards >= ruins * 0.5, `most ruins are guarded (${guards} of ${ruins})`);
  assert.deepEqual([...kinds].sort(), ['camp', 'cave', 'chest', 'ruins', 'shrine'], 'every kind of site is held somewhere');
  assert.deepEqual([...free].sort(), ['camp', 'cave', 'chest', 'ruins', 'shrine'], 'every kind of site is free somewhere');
});

test('placement follows the sanctuary, which follows the map\'s size: the same seed and size give the same enemies', () => {
  // The sanctuary stands by the south-west wall (world/world.js), so it moves with the map's radius, and with
  // it everything measured from it: the clearing round it, the tiers, where bears may roam. Placement is
  // therefore fixed by (seed, radius), no longer by the seed alone.
  const big = createWorld('everwake', WORLD.radius);
  const small = worldOf('everwake');
  assert.ok(!hexEquals(big.sanctuary, small.sanctuary));
  assert.deepEqual(createWorld('everwake', WORLD.radius).enemySpawns, big.enemySpawns);
  for (const w of [big, small]) {
    for (const e of w.enemySpawns) if (!e.site) assert.ok(hexDistance(e, w.sanctuary) >= CLEARANCE);
  }
});

test('golden fingerprint (bump ENEMY_LAYOUT_VERSION if this changes on purpose)', () => {
  const w = worldOf('everwake');
  assert.equal(w.enemyLayoutVersion, ENEMY_LAYOUT_VERSION);
  let h = 0;
  for (const e of w.enemySpawns) h = (Math.imul(h, 31) + e.q * 131 + e.r * 7 + e.type.length) | 0;
  assert.deepEqual({ n: w.enemySpawns.length, h }, { n: 62, h: GOLDEN_HASH });
});
const GOLDEN_HASH = -2137403587; // layout 12: more beasts the further out, and packs (40 before); layout 11: the countries' beasts and lords; layout 10: no husk holds a ruin in the Inner Wilds (this world had none); layout 9: sparser resource nodes (POI layout 10); layout 8: keepers of the stair's seals; layout 6: guards follow the denser sites; 5: the sanctuary by the south-west wall (4: guards at every kind of site; 2: adders, crows, bears, wisps and warden husks; 3: none near the pass)

test('a new game puts every enemy at home, unaware, at full health', () => {
  const w = worldOf('everwake');
  const game = createGame(w);
  assert.equal(game.enemies.list.length, w.enemySpawns.length);
  for (const e of game.enemies.list) {
    const s = w.enemySpawns[e.id];
    assert.ok(hexEquals(e.position, s) && hexEquals(e.home, s));
    assert.equal(e.mode, 'idle');
    // (A site's guard has GUARD.health times its kind's health, before its rank's share; a keeper of the stair's seals has its own.)
    // (One of a pack has PACK.health times it: tests/packs.test.js.)
    const base = Math.round((ENEMY_TYPES[e.type].health + tierDefOf(w, s).health) * (e.site ? GUARD.health : e.pack !== undefined ? PACK.health : 1));
    assert.equal(e.health, ownNumbers(e.type) ? ENEMY_TYPES[e.type].health : rankedHealth(base, e.elite), 'full health for its home tier (G10), an elite\'s share more');
    assert.equal(e.maxHealth, e.health);
    if (ENEMY_TYPES[e.type].keeper && e.site) {
      assert.equal(game.enemies.at(s), null, 'keepers leave the exterior hex free');
      assert.deepEqual(game.enemies.holding(e.site), [e]);
    } else assert.equal(game.enemies.at(s), e);
  }
});

// ---------------------------------------------------------------- roster

test('the roster keeps one enemy per hex and tracks moves', () => {
  const r = createEnemies([{ id: 0, type: 'wolf', q: 1, r: 1 }]);
  assert.throws(() => r.add('boar', hex(1, 1)), /occupied/);
  assert.throws(() => r.add('dragon', hex(2, 2)), /unknown/);
  const b = r.add('boar', hex(3, 1));
  assert.equal(b.id, 1);
  r.moveTo(b, hex(4, 1));
  assert.equal(r.at(hex(3, 1)), null);
  assert.equal(r.at(hex(4, 1)), b);
  b.health = 0;
  assert.equal(r.at(hex(4, 1)), null, 'the dead occupy nothing');
});

// ---------------------------------------------------------------- AI

test('an idle enemy notices the player within its detect range, and not beyond', () => {
  const { game, turns } = setup();
  const wolf = game.enemies.add('wolf', hex(10, 2));
  place(game, hex(4, 2)); // 6 away
  let r = move(turns, game, hex(5, 2)); // 5 away: out of range
  assert.deepEqual(types(r), []);
  assert.equal(wolf.mode, 'idle');
  assert.ok(hexEquals(wolf.position, hex(10, 2)), 'unaware enemies stay home');
  assert.equal(r.interrupt, null);

  r = move(turns, game, hex(6, 2)); // 4 away: noticed
  assert.deepEqual(types(r), ['enemyDetected']);
  assert.equal(wolf.mode, 'hunting');
  assert.deepEqual(r.interrupt, { reason: 'enemy' }, 'being noticed interrupts travel');
  assert.ok(hexEquals(wolf.position, hex(9, 2)), 'and it closes in the same turn');
  assert.ok(game.memory.isVisible(wolf.position), 'anything that notices you is in sight');
  assert.deepEqual(r.events[0], { type: 'enemyDetected', id: wolf.id, enemy: 'wolf', at: hex(9, 2), from: hex(6, 2) });
});

test('a hunting enemy approaches one hex per turn and attacks only when adjacent', () => {
  const { game, turns } = setup();
  const wolf = game.enemies.add('wolf', hex(10, 2));
  place(game, hex(6, 2));
  wait(turns, game); // noticed, steps to 9
  assert.equal(hexDistance(wolf.position, game.player.position), 3);
  let r = wait(turns, game);
  assert.deepEqual(types(r), []);
  assert.equal(hexDistance(wolf.position, game.player.position), 2);
  assert.equal(r.interrupt, null, 'a chase in progress does not interrupt every step');
  r = wait(turns, game);
  assert.equal(hexDistance(wolf.position, game.player.position), 1);
  assert.deepEqual(types(r), [], 'arriving beside you is not yet an attack');
  const before = JSON.stringify(game.player);
  r = wait(turns, game);
  assert.deepEqual(types(r), ['enemyEngaged']);
  assert.deepEqual(r.interrupt, { reason: 'battle' });
  assert.equal(r.events[0].charge, false);
  assert.equal(JSON.stringify(game.player), before, 'engaging deals no blow on the map (G08: battles do)');
  assert.equal(hexDistance(wolf.position, game.player.position), 1, 'it holds its ground to engage');
});

test('the battle handoff receives every enemy that engages, after all have acted', () => {
  const { game } = asciiGame(FIELD);
  game.player.health = 3; // hurt: the wolves are not wary
  const calls = [];
  const startBattle = (g, engaged) => { calls.push(engaged.map((e) => e.type)); return [{ type: 'battleStarted' }]; };
  const turns = createTurnSystem({ reactions: [createEnemyReaction({ startBattle })] });
  game.enemies.add('wolf', hex(8, 2));
  game.enemies.add('wolf', hex(6, 2));
  place(game, hex(7, 2));
  const r = wait(turns, game);
  assert.deepEqual(calls, [['wolf', 'wolf']]);
  assert.deepEqual(types(r).slice(-1), ['battleStarted']);
  assert.deepEqual(r.interrupt, { reason: 'battle' });
  // While a battle runs, the world's enemies do nothing.
  game.battle = {};
  const pos = JSON.stringify(game.enemies.list);
  assert.equal(createEnemyReaction({ startBattle })(game, { turn: 5, action: { type: 'wait' } }), undefined);
  assert.equal(JSON.stringify(game.enemies.list), pos);
});

test('enemies path around obstacles and never step onto blocked terrain', () => {
  // A mountain wall with a gap at the bottom; the wolf starts behind it.
  const rows = [
    '. . . . . M . . . . . .',
    '. . . . . M . . . . . .',
    'S . . . . M . . . . . .',
    '. . . . . M . . . . . .',
    '. . . . . . . . . . . .',
  ];
  const { game, turns, world } = setup(rows);
  const wolf = game.enemies.add('wolf', hex(7, 1));
  place(game, hex(4, 1));
  const visited = [];
  for (let i = 0; i < 12 && hexDistance(wolf.position, game.player.position) > 1; i++) {
    wait(turns, game);
    visited.push(wolf.position);
  }
  assert.equal(hexDistance(wolf.position, game.player.position), 1, 'it reaches the player around the wall');
  for (const h of visited) assert.ok(world.isWalkable(h), `${hexKey(h)} is walkable`);
  assert.ok(visited.some((h) => h.r === 4), 'it went through the gap');
  for (let i = 1; i < visited.length; i++) assert.ok(hexDistance(visited[i - 1], visited[i]) <= 1, 'one hex per turn');
});

test('an enemy with no way to the player waits rather than crossing blocked ground', () => {
  const rows = [
    '. . . . W W . . . .',
    'S . . . W W . . . .',
    '. . . . W W . . . .',
  ];
  const { game, turns } = setup(rows);
  const wolf = game.enemies.add('wolf', hex(7, 1));
  place(game, hex(3, 1));
  for (let i = 0; i < 4; i++) wait(turns, game);
  assert.equal(wolf.mode, 'hunting');
  assert.ok(wolf.position.q >= 6, 'it stays on its side of the water');
});

test('a hunting enemy gives up beyond its leash, walks home and settles', () => {
  const { game, turns } = setup();
  const boar = game.enemies.add('boar', hex(19, 2));
  const wolf = game.enemies.add('wolf', hex(12, 2));
  place(game, hex(8, 2));
  wait(turns, game);
  assert.equal(wolf.mode, 'hunting');
  // Run west; the wolf follows until the gap exceeds its leash.
  // A wolf is as fast as the player, so put the distance in directly.
  place(game, hex(2, 0));
  const r = wait(turns, game);
  const dis = r.events.find((e) => e.type === 'enemyDisengaged');
  assert.ok(dis, 'it gives up');
  assert.equal(dis.reason, 'distance');
  assert.equal(wolf.mode, 'returning');
  assert.equal(enemyIntent(game, wolf), 'return');
  for (let i = 0; i < 20 && wolf.mode !== 'idle'; i++) wait(turns, game);
  assert.equal(wolf.mode, 'idle');
  assert.ok(hexEquals(wolf.position, wolf.home), 'back home');
  assert.equal(boar.mode, 'idle', 'enemies that never noticed stay put');
  assert.ok(hexEquals(boar.position, hex(19, 2)));
});

test('a wolf keeps pace with a fleeing player (same speed: running alone does not shake it)', () => {
  const { game, turns } = setup();
  const wolf = game.enemies.add('wolf', hex(14, 2));
  place(game, hex(10, 2));
  wait(turns, game); // noticed
  // The player walks west each turn; the wolf keeps pace (same speed), never further than it was.
  let gap = hexDistance(wolf.position, game.player.position);
  for (let q = 9; q >= 3; q--) {
    move(turns, game, hex(q, 2));
    const d = hexDistance(wolf.position, game.player.position);
    assert.ok(d <= gap, 'same speed: no gap opens');
    gap = d;
  }
  assert.equal(wolf.mode, 'hunting');
});

test('reaching the sanctuary ward ends any chase; enemies never enter it', () => {
  const { game, turns, marks } = setup();
  const wolf = game.enemies.add('wolf', hex(5, 2));
  place(game, hex(2, 2));
  wait(turns, game); // noticed, steps to 4,2
  assert.equal(wolf.mode, 'hunting');
  const r = move(turns, game, hex(1, 2)); // inside the ward (1 from S)
  assert.ok(hexDistance(game.player.position, marks.S) < SANCTUARY_WARD);
  assert.equal(r.events.find((e) => e.type === 'enemyDisengaged')?.reason, 'sanctuary');
  // Even when the player stands at the ward's edge, the wolf stops outside it.
  const w2 = game.enemies.add('wolf', hex(4, 4));
  place(game, hex(2, 3));
  for (let i = 0; i < 6; i++) {
    wait(turns, game);
    for (const e of [wolf, w2]) assert.ok(hexDistance(e.position, marks.S) >= SANCTUARY_WARD, 'outside the ward');
  }
});

test('a boar charges along a straight line and strikes in the same turn', () => {
  const { game, turns } = setup();
  const boar = game.enemies.add('boar', hex(12, 2));
  place(game, hex(8, 2)); // 4 away: out of its detect range (3)
  const r0 = move(turns, game, hex(9, 2)); // 3 away in a straight line
  assert.equal(boar.mode, 'hunting');
  assert.deepEqual(types(r0), ['enemyDetected', 'enemyEngaged']);
  assert.equal(r0.events[1].charge, true);
  assert.ok(hexEquals(boar.position, hex(10, 2)), 'two hexes in one turn, ending beside you');
  assert.equal(enemyIntent(game, boar), 'attack');
});

test('a boar off the line closes in one hex at a time; a blocked line stops the charge', () => {
  const { game, turns } = setup();
  const boar = game.enemies.add('boar', hex(12, 1));
  place(game, hex(9, 3)); // dq −3, dr +2: 3 away, not on a straight line
  assert.equal(hexDistance(boar.position, game.player.position), 3);
  const r = wait(turns, game);
  assert.deepEqual(types(r), ['enemyDetected']);
  assert.equal(hexDistance(boar.position, game.player.position), 2, 'an ordinary step');

  const rows = ['S . . . . . . . . . . .', '. . . . . . . . . . . .', '. . . . . . . M . . . .'];
  const t = setup(rows);
  const b2 = t.game.enemies.add('boar', hex(9, 2));
  place(t.game, hex(6, 2)); // a straight line, but the dash (8,2 → 7,2) would cross the mountain at 7,2
  const r2 = wait(t.turns, t.game);
  assert.ok(!r2.events.some((e) => e.type === 'enemyEngaged'), 'no charge through a mountain');
  assert.ok(t.world.isWalkable(b2.position));
});

test('a boar turns back once you leave its territory', () => {
  const { game, turns } = setup();
  const boar = game.enemies.add('boar', hex(14, 2));
  place(game, hex(12, 2)); // 2 from home
  wait(turns, game);
  assert.equal(boar.mode, 'hunting');
  // Walk west: it follows (and strikes) until you are beyond its ground.
  let gaveUp = null;
  for (let q = 11; q >= 5 && !gaveUp; q--) {
    const r = move(turns, game, hex(q, 2));
    gaveUp = r.events.find((e) => e.type === 'enemyDisengaged') ?? null;
    if (gaveUp) assert.ok(hexDistance(game.player.position, boar.home) > ENEMY_TYPES.boar.territory);
  }
  assert.equal(gaveUp?.reason, 'territory');
  assert.ok(hexDistance(boar.position, game.player.position) <= ENEMY_TYPES.boar.leashRange, 'it was still close: territory, not distance');
  // Staying just outside its ground does not set it off again.
  for (let i = 0; i < 6; i++) assert.ok(!types(wait(turns, game)).includes('enemyDetected'));
  assert.equal(boar.mode === 'returning' || boar.mode === 'idle', true);
});

test('a skeleton moves only every other turn but attacks every turn', () => {
  const { game, turns } = setup();
  const sk = game.enemies.add('skeleton', hex(12, 2));
  place(game, hex(9, 2)); // 3 away: detect range
  const moved = [];
  for (let i = 0; i < 6; i++) {
    const before = sk.position;
    const r = wait(turns, game);
    moved.push(!hexEquals(before, sk.position) ? `m${r.turn % 2}` : types(r).includes('enemyEngaged') ? 'a' : '-');
  }
  // Turns 1..6: moves on even turns only; adjacent from turn 4, then attacks every turn.
  assert.deepEqual(moved, ['-', 'm0', '-', 'm0', 'a', 'a']);
});

test('enemies occupy hexes: the player cannot step onto one and they never stack', () => {
  const { game, turns } = setup();
  const wolf = game.enemies.add('wolf', hex(7, 2));
  place(game, hex(6, 2));
  const turn = game.clock.turn;
  const r = move(turns, game, hex(7, 2));
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'occupied');
  assert.equal(game.clock.turn, turn, 'refused: no turn passes, nothing reacts');
  assert.ok(hexEquals(wolf.position, hex(7, 2)));

  const pack = [game.enemies.add('wolf', hex(12, 1)), game.enemies.add('wolf', hex(12, 3)), game.enemies.add('boar', hex(11, 2))];
  for (let i = 0; i < 8; i++) {
    wait(turns, game);
    const all = [wolf, ...pack].map((e) => hexKey(e.position));
    assert.equal(new Set(all).size, all.length, 'one per hex');
    assert.ok(!all.includes(hexKey(game.player.position)), 'never on the player');
  }
});

test('nothing moves while idle or on refused actions', () => {
  const { game, turns } = setup();
  const wolf = game.enemies.add('wolf', hex(9, 2));
  place(game, hex(6, 2));
  wait(turns, game);
  const snap = JSON.stringify(game.enemies.list);
  // Idle: time passes in the real world, but no action is performed.
  assert.equal(JSON.stringify(game.enemies.list), snap);
  for (const bad of [{ type: 'move', to: hex(9, 9) }, { type: 'fly' }, { type: 'gather', at: hex(6, 2) }]) {
    assert.equal(turns.perform(game, bad).ok, false);
  }
  assert.equal(JSON.stringify(game.enemies.list), snap, 'refused actions run no reaction');
  assert.equal(wolf.mode, 'hunting');
});

test('being noticed interrupts travel after that step; the rest of the route remains', () => {
  const { game, turns } = setup();
  const wolf = game.enemies.add('wolf', hex(12, 2));
  place(game, hex(4, 2));
  game.memory.reveal(hex(8, 1), 5);
  const route = planRoute(game.world, game.player.position, hex(11, 0), { knows: game.memory.isKnown });
  const evs = [];
  const queue = [];
  const travel = createTravel({ step: (to) => turns.perform(game, { type: 'move', to }), onEvent: (e) => evs.push(e), schedule: (fn) => queue.push(fn), cancel: () => {} });
  travel.start(route.path);
  while (queue.length && travel.active) queue.shift()();
  const last = evs.at(-1);
  assert.equal(last.type, 'interrupted');
  assert.equal(last.reason, 'enemy');
  assert.equal(wolf.mode, 'hunting');
  assert.ok(hexDistance(game.player.position, hex(12, 2)) <= ENEMY_TYPES.wolf.detectRange + 1);
});

// ---------------------------------------------------------------- intent, tap, text

test('intent follows mode and distance', () => {
  const { game, turns } = setup();
  const wolf = game.enemies.add('wolf', hex(12, 2));
  place(game, hex(4, 2));
  assert.equal(enemyIntent(game, wolf), 'idle');
  place(game, hex(8, 2));
  wait(turns, game);
  assert.equal(enemyIntent(game, wolf), 'approach');
  place(game, hex(10, 2));
  assert.equal(enemyIntent(game, wolf), 'attack');
  const boar = game.enemies.add('boar', hex(13, 0));
  boar.mode = 'hunting';
  place(game, hex(10, 0));
  assert.equal(enemyIntent(game, boar), 'charge');
});

test('tapping a visible enemy inspects it; routes go around visible enemies', () => {
  const { game, world } = setup();
  const wolf = game.enemies.add('wolf', hex(4, 2));
  place(game, hex(2, 2));
  game.memory.reveal(hex(10, 2), 6); // mapped, but out of sight
  const enemyAt = (h) => (game.memory.isVisible(h) ? game.enemies.at(h) : null);
  const state = { position: game.player.position, preview: null, travelling: null, knows: game.memory.isKnown, enemyAt };
  const far = decideTap(world, state, hex(4, 2)).action;
  assert.equal(far.kind, 'enemy');
  assert.deepEqual(far.at, hex(4, 2));
  assert.ok(far.approach?.hunt && hexEquals(far.approach.target, hex(4, 2)), 'a far enemy: the way up to it is shown');
  assert.equal(hexDistance(far.approach.destination, hex(4, 2)), 1, 'the way ends beside it');
  game.enemies.moveTo(wolf, hex(3, 2));
  assert.deepEqual(decideTap(world, state, hex(3, 2)).action, { kind: 'enemy', at: hex(3, 2), approach: null }, 'adjacent: inspect, not step');
  const prev = decideTap(world, state, hex(5, 2)).action;
  assert.equal(prev.kind, 'preview');
  assert.ok(!prev.preview.path.some((h) => hexEquals(h, hex(3, 2))), 'the route avoids the wolf');
  // A hidden enemy is not known: the tap behaves as for an empty hex.
  game.enemies.add('boar', hex(15, 2));
  assert.ok(game.memory.isKnown(hex(15, 2)) && !game.memory.isVisible(hex(15, 2)));
  assert.equal(decideTap(world, state, hex(15, 2)).action.kind, 'preview');
});

test('tapping an enemy again walks up to it, or beside you sets on it', () => {
  const { game, world } = setup();
  game.enemies.add('wolf', hex(6, 2));
  game.enemies.add('boar', hex(6, 1));
  place(game, hex(2, 2));
  const enemyAt = (h) => (game.memory.isVisible(h) ? game.enemies.at(h) : null);
  const state = { position: game.player.position, preview: null, travelling: null, knows: game.memory.isKnown, enemyAt };
  const first = decideTap(world, state, hex(6, 2)).action;
  assert.equal(first.kind, 'enemy');
  assert.ok(!enemyAt(first.approach.destination), 'the way does not end on another enemy');
  assert.ok(!first.approach.path.some((h) => enemyAt(h)), 'nor walk through one');
  // The way shown, a second tap on the same enemy walks it.
  const second = decideTap(world, { ...state, preview: first.approach, selected: hex(6, 2) }, hex(6, 2)).action;
  assert.equal(second.kind, 'travel');
  assert.ok(second.preview.hunt);
  // A way shown up to one enemy is not walked by a tap on another.
  assert.equal(decideTap(world, { ...state, preview: first.approach }, hex(6, 1)).action.kind, 'enemy');
  // Beside you: the first tap inspects, the second (it selected) sets on it.
  place(game, hex(5, 2));
  const near = { ...state, position: game.player.position };
  assert.deepEqual(decideTap(world, near, hex(6, 2)).action, { kind: 'enemy', at: hex(6, 2), approach: null });
  assert.deepEqual(decideTap(world, { ...near, selected: hex(6, 2) }, hex(6, 2)).action, { kind: 'attack', at: hex(6, 2) });
  // While walking, a tap on an enemy stops the walk and inspects it.
  const walking = decideTap(world, { ...near, travelling: hex(9, 2), selected: hex(6, 2) }, hex(6, 2));
  assert.equal(walking.stop, true);
  assert.equal(walking.action.kind, 'enemy');
});

test('a beast selected farther off: its card, and Move to and attack', () => {
  const { game, world } = setup();
  const wolf = game.enemies.add('wolf', hex(6, 2));
  place(game, hex(2, 2));
  const enemyAt = (h) => (game.memory.isVisible(h) ? game.enemies.at(h) : null);
  const state = { position: game.player.position, preview: null, travelling: null, knows: game.memory.isKnown, enemyAt };
  const way = decideTap(world, state, hex(6, 2)).action.approach;
  const hunt = { at: hex(6, 2), enemy: wolf, away: 4, steps: way.path.length, wake: 'no Wake', preview: way };
  const options = contextOptions(game, { selected: hex(6, 2), hunt });
  assert.equal(options[0].kind, 'hunt', 'the beast selected comes first: its card is the one shown');
  const b = buttonFor(options[0], { foeInfo: () => ({ intent: 'idle', threat: 'beneath' }) });
  assert.equal(b.text, 'Move to and attack');
  assert.equal(b.where, `${way.path.length} steps · no Wake`);
  assert.equal(b.card.kicker, 'Wolf · 4 hexes away');
  assert.equal(b.card.threat, 'beneath');
  assert.equal(contextOptions(game, { travelling: true, hunt }).length, 0, 'not while walking');
  // Beside it and it selected: its Attack comes first, before anything else to do here.
  place(game, hex(5, 2));
  const near = contextOptions(game, { selected: hex(6, 2) });
  assert.equal(near[0].kind, 'attack');
  assert.deepEqual(near[0].o.at, hex(6, 2));
});

test('the hint after an enemy readout says what a second tap does', () => {
  const wolf = { type: 'wolf' };
  assert.equal(enemyText.describeHuntHint(wolf, { adjacent: true }), ' · tap it again or the sword to attack');
  assert.equal(enemyText.describeHuntHint(wolf, { steps: 3, wake: '+3 Wake' }), ' · 3 steps to reach it · +3 Wake · tap it again or the sword to walk up and attack');
  assert.match(enemyText.describeHuntHint({ type: 'wolf', site: { q: 0, r: 0 } }, { steps: 3, wake: '+3 Wake' }), /3 steps to reach it · \+3 Wake · tap it again or the sword to walk up and fight$/);
  assert.equal(enemyText.describeHuntHint(wolf, {}), '', 'no way to it: nothing to offer');
  assert.equal(enemyText.describeHuntHint({ type: 'wolf', site: { q: 0, r: 0 } }, { adjacent: true }), ' · tap it again or the sword to fight', 'a guard with its site in reach');
});

test('a site guard (a hunt lord, a keeper) is walked into reach of its site, and fought from there', () => {
  const { game, world } = setup();
  // The guard stands at (7, 2), beside its site at (8, 2).
  const guard = game.enemies.add('skeleton', hex(7, 2), game.enemies.nextId, { site: hex(8, 2) });
  place(game, hex(3, 2));
  const enemyAt = (h) => (game.memory.isVisible(h) ? game.enemies.at(h) : null);
  const state = { position: game.player.position, preview: null, travelling: null, knows: game.memory.isKnown, enemyAt };
  // Its site's ground not mapped yet: up beside the guard first (main.js walks on into reach as it comes into view).
  const early = decideTap(world, state, hex(7, 2)).action;
  assert.ok(early.approach && hexDistance(early.approach.destination, hex(7, 2)) === 1, 'beside the guard');
  game.memory.reveal(hex(8, 2), 2);
  const first = decideTap(world, state, hex(7, 2)).action;
  assert.equal(first.kind, 'enemy');
  assert.ok(first.approach?.hunt && hexEquals(first.approach.target, hex(7, 2)), 'the card is the guard’s');
  assert.equal(hexDistance(first.approach.destination, hex(8, 2)), 1, 'the way ends in reach of its site');
  assert.equal(decideTap(world, { ...state, preview: first.approach, selected: hex(7, 2) }, hex(7, 2)).action.kind, 'travel');
  // Its site in reach (not beside the guard itself): a second tap fights.
  place(game, hex(9, 2));
  const there = { ...state, position: game.player.position };
  assert.deepEqual(decideTap(world, there, hex(7, 2)).action, { kind: 'enemy', at: hex(7, 2), approach: null });
  assert.deepEqual(decideTap(world, { ...there, selected: hex(7, 2) }, hex(7, 2)).action, { kind: 'attack', at: hex(7, 2) });
  // Its card's sword, in reach: Fight.
  const b = buttonFor({ kind: 'hunt', o: { at: hex(7, 2), enemy: guard, away: 2, steps: 0, wake: '', preview: null } }, { foeInfo: () => ({ threat: 'fair' }) });
  assert.equal(b.label, 'Fight the skeleton');
  assert.equal(b.icon, 'shortSword');
  assert.equal(b.card.title, 'Skeleton');
});

test('enemy events go to the log, not the journal', () => {
  const { game, turns } = setup();
  game.enemies.add('wolf', hex(9, 2));
  place(game, hex(6, 2));
  wait(turns, game);
  assert.ok(game.log.some((e) => e.type === 'enemyDetected'));
  assert.ok(!game.journal.entries.some((e) => e.type.startsWith('enemy')));
});

// ---------------------------------------------------------------- wary beasts

test('a beast that reads "beneath you" keeps its distance: it notices you and does not hunt', () => {
  const { game, turns } = setup();
  game.player.health = game.player.maxHealth; // whole again: a lone wolf is beneath you
  const wolf = game.enemies.add('wolf', hex(9, 2));
  place(game, hex(6, 2));
  assert.equal(threatOf(game, wolf), 'beneath');
  assert.equal(shiesFrom(game, wolf), true);
  const r = wait(turns, game);
  assert.deepEqual(types(r), ['enemyShied']);
  assert.equal(r.interrupt, null, 'travel is not stopped for it');
  assert.equal(wolf.mode, 'returning');
  assert.equal(describeEvent(r.events[0]), 'The wolf sees you and keeps its distance');
  // It stays where it lives while you are near, and says nothing more; walk right up to it and no fight starts.
  for (const h of [hex(7, 2), hex(8, 2)]) {
    const step = move(turns, game, h);
    assert.deepEqual(types(step).filter((t) => t.startsWith('enemy')), []);
  }
  assert.ok(hexEquals(wolf.position, hex(9, 2)));
  assert.equal(game.battle ?? null, null);
  // Hurt, the same wolf is a fair fight, and the next one that notices you hunts.
  game.player.health = 3;
  assert.equal(shiesFrom(game, wolf), false);
  const other = game.enemies.add('wolf', hex(4, 2));
  wait(turns, game);
  assert.equal(other.mode, 'hunting');
});

test('the beasts the Wake brought and site guards are never wary; elites only on the first expedition', () => {
  const { game } = setup();
  game.player.health = game.player.maxHealth;
  const plain = game.enemies.add('wolf', hex(9, 2));
  assert.equal(shiesFrom(game, plain), true);
  const brought = game.enemies.add('wolf', hex(11, 2), game.enemies.nextId, { transient: true });
  assert.equal(shiesFrom(game, brought), false);
  const guard = game.enemies.add('wolf', hex(13, 2), game.enemies.nextId, { site: hex(14, 2) });
  assert.equal(shiesFrom(game, guard), false);
  const elite = game.enemies.add('wolf', hex(15, 2));
  elite.elite = ['enraged'];
  // An elite holds back on the first expedition (its affix is met by choice), and hunts from the second.
  game.expedition.number = 1;
  assert.equal(shiesFrom(game, elite), true);
  game.expedition.number = 2;
  assert.equal(shiesFrom(game, elite), false);
  assert.equal(shiesFrom(game, game.enemies.add('hound', hex(17, 2))), false);
});

test('the fight with a wary beast is yours to start: the attack action', () => {
  const { game } = asciiGame(FIELD);
  const started = [];
  const turns = createTurnSystem({ reactions: [createEnemyReaction()] });
  const wolf = game.enemies.add('wolf', hex(8, 2));
  place(game, hex(6, 2));
  assert.deepEqual(attackOptions(game), [], 'none beside you');
  assert.deepEqual(checkAttack(game, hex(8, 2)), { ok: false, reason: 'tooFar' });
  assert.deepEqual(checkAttack(game, hex(5, 2)), { ok: false, reason: 'noEnemy' });
  place(game, hex(7, 2));
  const options = attackOptions(game);
  assert.equal(options.length, 1);
  assert.equal(options[0].enemy, wolf);
  // The context row offers it, and its button performs the action.
  const offered = contextOptions(game).filter((o) => o.kind === 'attack');
  assert.equal(offered.length, 1);
  assert.equal(buttonFor(offered[0]).text, 'Attack wolf');
  assert.deepEqual(actionFor(offered[0]), { type: 'attack', at: hex(8, 2) });
  // With what the fight reads (main.js foeInfo), its button carries the beast's card, as a place's does.
  const info = { intent: 'idle', threat: 'fair', spoils: 'supplies', pouch: 0, sealed: false };
  const card = buttonFor(offered[0], { foeInfo: () => info }).card;
  assert.equal(card.kicker, 'Wolf · to the east');
  assert.equal(card.threat, 'fair');
  assert.match(card.lines[0].text, /^\d+\/\d+ · a fair fight$/);
  // Kept small: the one line, and the rest behind its tag (what it is doing, how it fights, what it pays).
  assert.equal(card.lines.length, 2);
  const about = card.lines.find((l) => l.text === 'About it')?.about ?? '';
  assert.ok(/^Has not noticed you\./.test(about) && /supplies/.test(about), about);
  assert.equal(buttonFor(offered[0], { foeInfo: () => info }).icon, 'shortSword', 'its button is a sword');
  // A site's guard is not attacked this way: its fight starts at its site.
  const guard = game.enemies.add('skeleton', hex(7, 1), game.enemies.nextId, { site: hex(7, 0) });
  assert.deepEqual(checkAttack(game, guard.position), { ok: false, reason: 'guard' });
  assert.ok(!attackOptions(game).some((o) => o.enemy === guard));
  // Taken, the battle starts with it.
  const r = turns.perform(game, { type: 'attack', at: hex(8, 2) });
  assert.equal(r.ok, true);
  assert.deepEqual(types(r).slice(0, 2), ['enemyChallenged', 'battleStarted']);
  assert.deepEqual(game.battle.enemies().map((e) => e.id), [wolf.id]);
  assert.equal(describeEvent(r.events[0]), 'You go for the wolf');
  void started;
});
