/**
 * Threat levels and night ambushes (G09): each threat level's effect in
 * isolation, the ambush odds and roll, the battle an ambush starts and the
 * dawn that follows it, transient enemies, and their saves.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexDistance, hexEquals, hexNeighbors } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { NIGHT, THREAT } from '../src/data/expeditionTuning.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { inSanctuaryWard } from '../src/systems/enemies.js';
import {
  ambushChance, chargeOf, detectRangeOf, enemyAttackOf, enemyMaxHealth, postOf, threatOf,
} from '../src/systems/threat.js';
import { threatSpawns } from '../src/systems/dawn.js';
import { ambushRoll, campPreview, campSite, CAMP_RISK, dawnStamina } from '../src/systems/night.js';
import { restoreGame } from '../src/systems/persistence.js';
import { addItem } from '../src/systems/inventory.js';
import * as CT from '../src/ui/campText.js';
import * as K from '../src/ui/clockText.js';
import { winBattle, fleeBattle, loseBattle } from './helpers/battle.js';
import { giveStamina, saveGame } from './helpers/stamina.js';

const RADIUS = 40;
const SEED = 'everwake';
const world = createWorld(SEED, RADIUS);
const opts = { radius: RADIUS, makeWorld: (s, r) => (s === SEED && r === RADIUS ? world : createWorld(s, r)) };

/** A fresh game in the shared world, with plenty of stamina, standing on `at` (mapped and walked). */
function setup(at = null) {
  const game = giveStamina(createGame(world));
  if (at) moveTo(game, at);
  return { game, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}
function moveTo(game, at) {
  game.player.position = { q: at.q, r: at.r };
  game.memory.observe(at, SIGHT_RADIUS);
  game.memory.markWalked(at);
}
const enemyOf = (game, type) => game.enemies.list.find((e) => e.type === type && !e.transient);

/** A quiet camp hex just outside the ward: walkable, no POI, nobody within 6 hexes. */
function quietCamp(game, site = null) {
  const s = world.sanctuary;
  for (let d = 2; d <= 8; d++) {
    for (const h of world.enemySpawns.length ? hexRingOf(s, d) : []) {
      if (!world.has(h) || !world.isWalkable(h) || world.poiAt(h) || inSanctuaryWard(world, h)) continue;
      const t = world.tileAt(h).terrain;
      if (t === 'shallowWater' || t === 'deepWater') continue;
      if (site && campSite(world, h) !== site) continue;
      if (game.enemies.list.some((e) => e.health > 0 && hexDistance(e.position, h) <= 6)) continue;
      if (!hexNeighbors(h).some((n) => world.isWalkable(n) && !inSanctuaryWard(world, n) && !world.poiAt(n))) continue;
      return h;
    }
  }
  throw new Error('no quiet camp');
}
function hexRingOf(c, d) {
  const out = [];
  for (let q = -d; q <= d; q++) for (let r = Math.max(-d, -q - d); r <= Math.min(d, -q + d); r++) {
    const h = hex(c.q + q, c.r + r);
    if (hexDistance(h, c) === d) out.push(h);
  }
  return out;
}

/** The first night (from `from`) whose roll hits (`hit`) or misses at `chance`. */
function nightWhere(game, chance, hit, from = 1) {
  for (let n = from; n < from + 200; n++) if ((ambushRoll(game, n) < chance) === hit) return n;
  throw new Error('no such night');
}

/** Ready a camp tonight at `at` with `threat` before the night and the given roll outcome. */
function campTonight(game, at, threat, hit) {
  moveTo(game, at);
  const x = game.expedition;
  x.threat = threat;
  const chance = ambushChance(CAMP_RISK[campSite(world, at)], threat + NIGHT.threatPerNight);
  const night = nightWhere(game, chance, hit);
  x.nights = night - 1;
  x.fatigue = 0;
  addItem(game.player.inventory, 'food', 3);
  return { night, chance };
}

// ---------------------------------------------------------------- threat 0 and each level

test('threat 0 is the world as it was: the same detection, charge, damage and home', () => {
  const { game } = setup();
  assert.equal(threatOf(game), 0);
  for (const e of game.enemies.list.slice(0, 30)) {
    const def = ENEMY_TYPES[e.type];
    assert.equal(detectRangeOf(game, e), def.detectRange);
    assert.equal(chargeOf(game, e), def.charge ?? 0);
    assert.ok(hexEquals(postOf(game, e), e.home));
  }
  const near = { type: 'wolf', home: world.sanctuary };
  assert.equal(enemyAttackOf(game, near), ENEMY_TYPES.wolf.attack, 'an Inner Wilds wolf at threat 0');
  game.expedition.status = 'ended';
  game.expedition.threat = 5;
  assert.equal(threatOf(game), 0, 'between expeditions there is no threat');
});

test('threat 1: enemies notice you from 1 hex further, never beyond your sight', () => {
  const { game } = setup();
  const boar = enemyOf(game, 'boar');
  const wolf = enemyOf(game, 'wolf');
  game.expedition.threat = 1;
  assert.equal(detectRangeOf(game, boar), ENEMY_TYPES.boar.detectRange + THREAT.detectBonus);
  assert.equal(detectRangeOf(game, wolf), SIGHT_RADIUS, 'a wolf already sees as far as you: capped');
  game.progress.upgrades.cartographer = 1;
  assert.equal(detectRangeOf(game, wolf), ENEMY_TYPES.wolf.detectRange + 1, 'wider sight lifts the cap');
  delete game.progress.upgrades.cartographer;
  game.progress.upgrades.pathfinder = 1;
  assert.equal(detectRangeOf(game, boar), ENEMY_TYPES.boar.detectRange + THREAT.detectBonus - 1, 'stealth still counts');
});

test('threat 1 in play: a boar 4 hexes away notices you only once the wild has woken', () => {
  for (const threat of [0, 1]) {
    const { game, turns } = setup();
    const boar = enemyOf(game, 'boar');
    const spot = hexRingOf(boar.home, 4)
      .find((h) => world.has(h) && world.isWalkable(h) && !game.enemies.at(h) && !inSanctuaryWard(world, h)
        && !game.enemies.list.some((e) => e !== boar && e.health > 0 && hexDistance(e.position, h) <= 5));
    assert.ok(spot, 'a quiet hex 4 from a boar');
    moveTo(game, spot);
    game.expedition.threat = threat;
    const r = turns.perform(game, { type: 'wait' });
    assert.equal(r.ok, true);
    assert.equal(boar.mode, threat === 0 ? 'idle' : 'hunting', `threat ${threat}`);
  }
});

test('threat 2: extra beasts each dawn beyond your sight, on seeded suitable hexes, and transient', () => {
  const { game } = setup();
  const at = quietCamp(game);
  moveTo(game, at);
  game.expedition.threat = 1;
  assert.deepEqual(threatSpawns(game), [], 'none at threat 1');
  game.expedition.threat = 2;
  game.expedition.nights = 3;
  const before = game.enemies.list.length;
  const twin = setup(at).game;
  twin.expedition.threat = 2;
  twin.expedition.nights = 3;
  const events = threatSpawns(game);
  assert.equal(events.length, THREAT.extraSpawnsPerDawn);
  assert.deepEqual(threatSpawns(twin), events, 'seeded: the same seed, expedition and night give the same spawns');
  for (const e of events) {
    assert.equal(e.type, 'enemySpawned');
    assert.equal(e.transient, true);
    const d = hexDistance(e.at, at);
    assert.ok(d > SIGHT_RADIUS && d <= SIGHT_RADIUS + THREAT.spawnBeyondSight, `beyond sight: ${d}`);
    const tile = world.tileAt(e.at).terrain;
    assert.ok(ENEMY_TYPES[e.enemy].habitat[tile] > 0, `${e.enemy} suits ${tile}`);
    assert.ok(!world.poiAt(e.at) && world.isWalkable(e.at) && !inSanctuaryWard(world, e.at));
    const enemy = game.enemies.at(e.at);
    assert.equal(enemy.transient, true);
    assert.equal(enemy.mode, 'idle');
  }
  assert.equal(game.enemies.list.length, before + events.length);
  game.expedition.nights = 4;
  assert.notDeepEqual(threatSpawns(twin).map((e) => e.at), [], 'another night spawns again');
});

test('threat 3: wolves come in pairs and boars charge from 1 hex further', () => {
  const { game } = setup();
  const boar = enemyOf(game, 'boar');
  game.expedition.threat = 2;
  assert.equal(chargeOf(game, boar), ENEMY_TYPES.boar.charge);
  game.expedition.threat = 3;
  assert.equal(chargeOf(game, boar), ENEMY_TYPES.boar.charge + THREAT.boarChargeBonus);
  assert.equal(chargeOf(game, enemyOf(game, 'wolf')), 0, 'wolves do not charge');
  // Find a dawn whose spawn is a wolf: at threat 3 it brings a second.
  const at = quietCamp(game);
  moveTo(game, at);
  let pair = null;
  for (let n = 1; n < 60 && !pair; n++) {
    const g = setup(at).game;
    g.expedition.threat = 3;
    g.expedition.nights = n;
    const ev = threatSpawns(g);
    if (ev[0]?.enemy === 'wolf') pair = { ev, g, n };
  }
  assert.ok(pair, 'some dawn spawns a wolf');
  assert.equal(pair.ev.length, 2);
  assert.deepEqual([pair.ev[1].enemy, pair.ev[1].pair, hexDistance(pair.ev[0].at, pair.ev[1].at)], ['wolf', true, 1]);
  const g2 = setup(at).game;
  g2.expedition.threat = 2;
  g2.expedition.nights = pair.n;
  assert.equal(threatSpawns(g2).length, 1, 'at threat 2 the same wolf comes alone');
});

test('threat 3 in play: a boar charges from 4 hexes in a clear line', () => {
  const { game } = setup();
  const boar = game.enemies.list.find((e) => e.type === 'boar' && [0, 1, 2, 3, 4, 5].some((d) => lineClear(e.home, d, 4)));
  const d = [0, 1, 2, 3, 4, 5].find((i) => lineClear(boar.home, i, 4));
  const target = stepFrom(boar.home, d, 4);
  moveTo(game, target);
  boar.mode = 'hunting';
  game.expedition.threat = 2;
  const { chargePath } = enemiesApi;
  assert.equal(chargePath(game, boar), null, 'at threat 2 a boar charges from 3');
  game.expedition.threat = 3;
  assert.equal(chargePath(game, boar).length, 3, 'at threat 3 it dashes 3 hexes to end beside you');
});
const enemiesApi = await import('../src/systems/enemies.js');
function stepFrom(h, d, n) { let x = h; for (let i = 0; i < n; i++) x = hexNeighbors(x)[d]; return x; }
function lineClear(h, d, n) {
  for (let i = 1; i <= n; i++) {
    const x = stepFrom(h, d, i);
    if (!world.has(x) || !world.isWalkable(x) || inSanctuaryWard(world, x) || world.enemySpawns.some((s) => hexEquals(s, x))) return false;
  }
  return true;
}

test('threat 4: skeletons leave their ruins for posts beside other ruins, a new one each night', () => {
  const { game, turns } = setup();
  const skeletons = game.enemies.list.filter((e) => e.type === 'skeleton');
  game.expedition.threat = 3;
  for (const s of skeletons) assert.ok(hexEquals(postOf(game, s), s.home));
  game.expedition.threat = 4;
  const posts = new Set();
  for (let n = 0; n < 12; n++) {
    game.expedition.nights = n;
    for (const s of skeletons) {
      const p = postOf(game, s);
      assert.ok(hexDistance(p, s.home) <= THREAT.skeletonRoamRange);
      const besideRuin = hexNeighbors(p).some((h) => world.poiAt(h)?.type === 'ruins');
      assert.ok(hexEquals(p, s.home) || besideRuin, 'a post is beside a ruin');
      posts.add(`${s.id}:${p.q},${p.r}`);
    }
  }
  assert.ok(posts.size > skeletons.length, 'skeletons move between posts from night to night');
  // In play: an idle skeleton walks toward its post.
  game.expedition.nights = [...Array(12).keys()].find((n) => { game.expedition.nights = n; return skeletons.some((s) => !hexEquals(postOf(game, s), s.home)); });
  const walker = skeletons.find((s) => !hexEquals(postOf(game, s), s.home));
  const post = postOf(game, walker);
  const d0 = hexDistance(walker.position, post);
  for (let i = 0; i < 4; i++) turns.perform(game, { type: 'wait' });
  assert.equal(walker.mode, 'idle');
  assert.ok(hexDistance(walker.position, post) < d0, 'it heads for its post');
});

test('threat 5+: enemies deal +1 damage per level above 4, on the map and in battle', () => {
  const { game } = setup();
  const wolf = { type: 'wolf', home: world.sanctuary };
  for (const [threat, extra] of [[4, 0], [5, 1], [7, 3]]) {
    game.expedition.threat = threat;
    assert.equal(enemyAttackOf(game, wolf), ENEMY_TYPES.wolf.attack + extra, `threat ${threat}`);
  }
  // In battle: an ambush on the night threat reaches 5 brings a foe that hits 1 harder.
  const fresh = setup();
  const at = quietCamp(fresh.game);
  campTonight(fresh.game, at, 4, true);
  fresh.turns.perform(fresh.game, { type: 'camp' });
  const foe = fresh.game.battle.enemies()[0];
  assert.equal(foe.attack, ENEMY_TYPES[foe.type].attack + 1);
  assert.equal(foe.maxHealth, enemyMaxHealth(world, foe), 'health is not raised by threat');
});

// ---------------------------------------------------------------- ambushes

test('ambush odds by camp site and threat', () => {
  assert.equal(ambushChance('none', 9), 0, 'never on sanctuary ground');
  for (const [risk, base] of Object.entries(THREAT.ambushChance)) {
    if (risk === 'none') continue;
    assert.equal(ambushChance(risk, 0), base);
    assert.ok(Math.abs(ambushChance(risk, 3) - (base + 3 * THREAT.ambushPerThreat)) < 1e-9);
    assert.equal(ambushChance(risk, 40), THREAT.ambushMax);
  }
  assert.ok(ambushChance('low', 1) < ambushChance('normal', 1) && ambushChance('normal', 1) < ambushChance('high', 1));
  const { game } = setup();
  const a = ambushRoll(game, 3);
  assert.equal(ambushRoll(setup().game, 3), a, 'seeded and repeatable');
  assert.ok(a >= 0 && a < 1);
  const rolls = new Set(Array.from({ length: 20 }, (_, n) => ambushRoll(game, n).toFixed(6)));
  assert.ok(rolls.size > 15, 'each night rolls afresh');
});

test('the camp screen shows the ambush chance in words and what tonight\'s threat brings', () => {
  const { game } = setup();
  const at = quietCamp(game);
  moveTo(game, at);
  game.expedition.threat = 2;
  const p = campPreview(game);
  assert.deepEqual(p.threat, { now: 2, after: 3 });
  assert.equal(p.ambush, ambushChance(p.risk, 3));
  const rows = Object.fromEntries(CT.campView(p).rows.map((r) => [r.key, r.value]));
  assert.equal(rows.threat, '3 after tonight: wolves now hunt in pairs, and boars charge from further');
  assert.equal(rows.ambush, `${p.risk} (${Math.round(p.ambush * 100)}%)`);
  moveTo(game, hex(world.sanctuary.q + 1, world.sanctuary.r));
  assert.equal(CT.campView(campPreview(game)).rows.find((r) => r.key === 'ambush').value, 'none');
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(CT.threatEffect), [
    'enemies now notice you from further away', 'more beasts now roam beyond your sight',
    'wolves now hunt in pairs, and boars charge from further', 'skeletons now leave their ruins',
    'enemies now strike harder (+1 damage)', 'enemies now strike harder (+2 damage)',
  ]);
});

test('a missed ambush roll: the night ends with the usual dawn and the threat line', () => {
  const { game, turns } = setup();
  const at = quietCamp(game);
  const { night, chance } = campTonight(game, at, 0, false);
  const r = turns.perform(game, { type: 'camp' });
  assert.equal(r.ok, true);
  const ambush = r.events.find((e) => e.type === 'ambush');
  assert.deepEqual(ambush, { type: 'ambush', night, chance, hit: false });
  assert.equal(game.battle, null);
  // A site sighted from the camp (W05) may follow the dawn; it is no part of the night.
  const nightEvents = r.events.filter((e) => e.type !== 'discovered');
  assert.equal(nightEvents.at(-1).type, 'dawn');
  assert.match(CT.describeDawnReport(nightEvents), / · Threat 1: enemies now notice you from further away · Day \d+ dawns/);
});

test('an ambush hit starts a battle you cannot avoid, before dawn; winning it brings the usual dawn', () => {
  const { game, turns } = setup();
  const at = quietCamp(game);
  const { night } = campTonight(game, at, 0, true);
  const stamina = game.expedition.stamina;
  const r = turns.perform(game, { type: 'camp' });
  assert.equal(r.ok, true);
  const types = r.events.map((e) => e.type).filter((t) => t !== 'discovered'); // W05: a site may be sighted from the camp
  assert.deepEqual(types, ['camped', 'supper', 'fatigue', 'threat', 'ambush', 'battleStarted']);
  const ambush = r.events[4];
  assert.equal(ambush.hit, true);
  assert.equal(hexDistance(ambush.at, at), 1, 'it finds you at the camp');
  const foe = game.enemies.list.find((e) => e.id === ambush.id);
  assert.deepEqual([foe.transient, foe.type, foe.mode], [true, ambush.enemy, 'hunting']);
  assert.ok(game.battle, 'a battle is under way');
  assert.ok(hexEquals(game.battle.origin(), at));
  assert.deepEqual(game.expedition.dawnPending, { rest: false });
  assert.equal(game.expedition.stamina, stamina, 'no dawn yet');
  assert.match(CT.describeDawnReport(r.events), new RegExp(`Ambush! A ${ambush.enemy} finds your camp in the night$`));
  assert.equal(turns.perform(game, { type: 'wait' }).reason, 'inBattle', 'it cannot be skipped');

  const end = winBattle(turns, game);
  const dawn = end.events.find((e) => e.type === 'dawn');
  assert.ok(end.events.findIndex((e) => e.type === 'battleEnded') < end.events.indexOf(dawn), 'dawn follows the battle');
  const want = dawnStamina(NIGHT.fatiguePerNight, false, false);
  assert.deepEqual([dawn.day, dawn.night, dawn.stamina, dawn.lost, dawn.rested], [night + 1, night, want, stamina, false]);
  assert.deepEqual([game.expedition.stamina, game.expedition.dayStamina, game.expedition.dawnPending], [want, want, null]);
  assert.equal(end.events.filter((e) => e.type === 'dayPart').length, 0, 'the dawn event says it');
  assert.match(K.describeEvents(end.events), new RegExp(`Day ${night + 1} dawns: ${want} stamina`));
});

test('fleeing an ambush also brings the dawn (with Rest); a defeat is the usual defeat, with no dawn', () => {
  let { game, turns } = setup();
  let at = quietCamp(game);
  campTonight(game, at, 2, true);
  addItem(game.player.inventory, 'food', 3);
  let r = turns.perform(game, { type: 'camp', rest: true });
  assert.ok(game.battle);
  assert.deepEqual(game.expedition.dawnPending, { rest: true });
  r = fleeBattle(turns, game);
  const dawn = r.events.find((e) => e.type === 'dawn');
  assert.equal(dawn.rested, true);
  assert.equal(dawn.stamina, dawnStamina(game.expedition.fatigue, false, true));
  assert.equal(game.expedition.dawnPending, null);

  ({ game, turns } = setup());
  at = quietCamp(game);
  campTonight(game, at, 0, true);
  turns.perform(game, { type: 'camp' });
  r = loseBattle(turns, game);
  assert.equal(r.events.some((e) => e.type === 'dawn'), false);
  assert.equal(r.ended.outcome, 'defeated');
  assert.deepEqual([game.expedition.status, game.expedition.dawnPending, game.expedition.threat], ['ended', null, 0]);
  assert.equal(game.enemies.list.some((e) => e.transient), false, 'the ambusher is gone with the expedition');
});

test('a reload mid-ambush resumes the battle and still ends with the right dawn', () => {
  const { game, turns } = setup();
  const at = quietCamp(game);
  campTonight(game, at, 1, true);
  addItem(game.player.inventory, 'food', 3);
  turns.perform(game, { type: 'camp', rest: true });
  const saved = saveGame(game, { savedAt: 'x' });
  assert.deepEqual(saved.expedition.dawnPending, { rest: true });
  assert.ok(saved.enemies.transient.length >= 1);
  const back = restoreGame(JSON.parse(JSON.stringify(saved)), opts);
  assert.equal(back.ok, true, back.error);
  const g = back.game;
  assert.ok(g.battle);
  assert.deepEqual(g.expedition.dawnPending, { rest: true });
  const end = winBattle(turns, g);
  const want = winBattle(turns, game).events.find((e) => e.type === 'dawn');
  assert.deepEqual(end.events.find((e) => e.type === 'dawn'), want, 'the same dawn as without the reload');

  const bad = JSON.parse(JSON.stringify(saved));
  bad.battle = null;
  assert.match(restoreGame(bad, opts).error, /dawn is pending but no battle/);
  const bad2 = JSON.parse(JSON.stringify(saved));
  bad2.expedition.dawnPending = { rest: 'yes' };
  assert.match(restoreGame(bad2, opts).error, /dawnPending/);
});

// ---------------------------------------------------------------- transient enemies

test('transient enemies are removed on return, threat goes back to 0, the others are reset as before', () => {
  const { game, turns } = setup();
  const at = quietCamp(game);
  moveTo(game, at);
  game.expedition.threat = 3;
  game.expedition.nights = 2;
  const spawned = threatSpawns(game);
  assert.ok(spawned.length >= 1);
  const ids = spawned.map((e) => e.id);
  const original = game.enemies.list.filter((e) => !e.transient).length;
  moveTo(game, hex(world.sanctuary.q + 1, world.sanctuary.r));
  assert.equal(turns.perform(game, { type: 'wait' }).ok, true);
  const r = turns.perform(game, { type: 'return' });
  assert.equal(r.ok, true, r.reason);
  assert.equal(game.expedition.threat, 0);
  assert.equal(game.enemies.list.some((e) => ids.includes(e.id)), false);
  for (const id of ids) assert.equal(game.enemies.list.find((e) => e.id === id), undefined);
  assert.equal(game.enemies.list.length, original);
  setOut(game);
  assert.equal(game.enemies.list.length, original);
  assert.equal(game.enemies.nextId, world.enemySpawns.length, 'ids start again after the spawns');
});

test('the save round trip keeps transient enemies; bad transient enemies are refused', () => {
  const { game } = setup();
  const at = quietCamp(game);
  moveTo(game, at);
  game.expedition.threat = 3;
  game.expedition.nights = 5;
  threatSpawns(game);
  const extra = game.enemies.list.filter((e) => e.transient);
  assert.ok(extra.length >= 1);
  extra[0].health -= 1;
  const saved = saveGame(game, { savedAt: 'x' });
  assert.equal(saved.enemies.version, 2);
  assert.equal(saved.enemies.transient.length, extra.length);
  assert.equal(saved.enemies.list.length, world.enemySpawns.length);
  const back = restoreGame(JSON.parse(JSON.stringify(saved)), opts);
  assert.equal(back.ok, true, back.error);
  assert.deepEqual(saveGame(back.game, { savedAt: 'x' }), saved);
  const t = back.game.enemies.list.find((e) => e.id === extra[0].id);
  assert.deepEqual([t.transient, t.type, t.health], [true, extra[0].type, extra[0].health]);
  assert.equal(back.game.enemies.at(t.position), t);

  const variants = [
    [(d) => { d.enemies.transient[0][0] = 0; }, /already used/],
    [(d) => { d.enemies.transient[0][1] = 'dragon'; }, /unknown type/],
    [(d) => { d.enemies.transient[0][6] = 99; }, /impossible health/],
    [(d) => { d.enemies.transient[0][2] = world.sanctuary.q; d.enemies.transient[0][3] = world.sanctuary.r; }, /impossible home/],
    [(d) => { d.enemies.transient[0][4] = d.player.position.q; d.enemies.transient[0][5] = d.player.position.r; }, /enemy stands on the player/],
    [(d) => { d.enemies.transient = 'x'; }, /must be a list/],
    [(d) => { d.enemies.transient[0] = [1, 2]; }, /each transient enemy/],
  ];
  for (const [change, re] of variants) {
    const d = JSON.parse(JSON.stringify(saved));
    change(d);
    const out = restoreGame(d, opts);
    assert.equal(out.ok, false);
    assert.match(out.error, re);
  }
  // Version 1 of the roster (before G09) still loads, with no transient enemies.
  const old = JSON.parse(JSON.stringify(saved));
  old.enemies = { version: 1, list: old.enemies.list };
  const v1 = restoreGame(old, opts);
  assert.equal(v1.ok, true, v1.error);
  assert.equal(v1.game.enemies.list.some((e) => e.transient), false);
});

test('a transient enemy saved between expeditions is refused', () => {
  const { game, turns } = setup();
  moveTo(game, hex(world.sanctuary.q + 1, world.sanctuary.r));
  turns.perform(game, { type: 'wait' });
  assert.equal(turns.perform(game, { type: 'return' }).ok, true);
  const saved = saveGame(game, { savedAt: 'x' });
  const far = world.enemySpawns.at(-1);
  const spot = hexNeighbors(far).find((h) => world.isWalkable(h) && !world.poiAt(h) && !world.enemySpawns.some((s) => hexEquals(s, h)));
  saved.enemies.transient = [[world.enemySpawns.length, 'wolf', spot.q, spot.r, spot.q, spot.r, 8, 'idle']];
  assert.match(restoreGame(saved, opts).error, /transient enemies are saved between expeditions/);
});
