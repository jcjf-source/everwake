import { EVENTS } from '../src/data/events.js';
import { isGated } from '../src/systems/tools.js';
import { TIERS } from '../src/data/expeditionTuning.js';
import { findsOnly } from './helpers/findsOnly.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexDistance, hexKey, hexNeighbors, hexesInRange } from '../src/world/hex.js';
import { TERRAIN } from '../src/data/terrain.js';
import { countryDef } from '../src/data/countries.js';
import { POI_TYPES, POI_TYPE_IDS, validatePoiType } from '../src/data/pois.js';
import {
  placePois, poiSuitability, rollFind, rollFindEntry, POI_LAYOUT_VERSION, MIN_SPACING, SAME_TYPE_SPACING, SANCTUARY_CLEARANCE,
} from '../src/world/poiPlacement.js';
import { poiState, checkInteract, interactOptions, discoverIn, INTERACT_REACH } from '../src/systems/pois.js';
import { createJournal, restoreJournal } from '../src/systems/journal.js';
import { createWorldChanges, restoreWorldChanges } from '../src/world/worldChanges.js';
import { countOf } from '../src/systems/inventory.js';
import { lootItems } from '../src/data/items.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { createTravel } from '../src/systems/travel.js';
import { createWorld } from '../src/world/world.js';
import { createMapMemory, FOG } from '../src/world/mapMemory.js';
import { hashString } from '../src/core/rng.js';
import * as P from '../src/ui/poiText.js';
import * as clockText from '../src/ui/clockText.js';
import { rarityOf } from '../src/data/items.js';

/** The row of `rows` the find `f` came from, a `{ gear: tier }` in it rolled into one piece; -1 if none. */
const rowOf = (rows, f) => rows.findIndex(([, e]) => {
  if (!('gear' in e)) return JSON.stringify(e) === JSON.stringify(f);
  const { gear, ...rest } = e;
  const piece = Object.keys(f).filter((k) => !(k in rest));
  return piece.length === 1 && rarityOf(piece[0]) !== null && Object.entries(rest).every(([k, n]) => f[k] === n);
});
import { asciiGame } from './helpers/asciiMap.js';

// A long open strip. S at (0,0); sight radius 4 maps everything within 4.
const MAP = [
  'S . . . . . . . . . . .',
  '. . . . . . . . . . . .',
  '. . . . . . . . . . . .',
];

/** POIs: a chest next to S, ruins three hexes away, a shrine next to S, a camp out of sight (but within the shrine's reach), a cave beyond both. */
function setup() {
  const { game, world } = asciiGame(MAP);
  world.setPoi(hex(1, 0), 'chest', 1, 'Mossy strongbox');
  world.setPoi(hex(3, 0), 'ruins', 3, 'Broken chapel');
  world.setPoi(hex(0, 1), 'shrine', 1, 'Wayshrine');
  world.setPoi(hex(7, 1), 'camp', 1, 'Cold hearth');
  world.setPoi(hex(11, 2), 'cave', 1, 'Dark hollow');
  return { game, world, turns: createTurnSystem() };
}

/** Everything an interaction could change. */
const snapshot = (game) => JSON.stringify({
  position: game.player.position,
  turn: game.clock.turn,
  log: game.log,
  journal: game.journal.serialize(),
  items: game.player.inventory.items,
  changes: game.changes.serialize(),
  known: game.memory.serialize().known,
});

/** Manual timer: scheduled steps run only when the test ticks. */
function manualTimer() {
  const queue = [];
  return {
    schedule: (fn) => { const t = { fn, live: true }; queue.push(t); return t; },
    cancel: (t) => { t.live = false; },
    tick() {
      const t = queue.find((x) => x.live);
      if (!t) return false;
      t.live = false;
      t.fn();
      return true;
    },
  };
}

// ---------------------------------------------------------------- data

test('POI type definitions are valid, and broken ones are caught', () => {
  assert.deepEqual([...POI_TYPE_IDS].sort(), ['anomaly', 'camp', 'cave', 'chest', 'lair', 'lookout', 'pass', 'ruins', 'shrine', 'waystone']);
  for (const d of Object.values(POI_TYPES)) assert.deepEqual(validatePoiType(d), [], d.id);
  const ok = POI_TYPES.chest;
  for (const bad of [
    { ...ok, uses: [0, 1] },
    { ...ok, names: [] },
    { ...ok, finds: [] },
    { ...ok, finds: [[1, { wood: 1 }]] },
    { ...ok, finds: { ...ok.finds, inner: [] } },
    { ...ok, finds: { ...ok.finds, mid: [[1, {}]] } },
    { ...ok, finds: { ...ok.finds, deep: [[1, { gold: 1 }]] } },
    { ...ok, finds: { ...ok.finds, inner: [[0, { wood: 1 }]] } },
    { ...ok, finds: { inner: ok.finds.inner, mid: ok.finds.mid } },
    { ...ok, finds: { ...ok.finds, far: ok.finds.deep } },
    { ...ok, effect: 'teleport' },
    { ...POI_TYPES.shrine, revealRadius: 0 },
  ]) assert.ok(validatePoiType(bad).length > 0, JSON.stringify(bad));
});

// ---------------------------------------------------------------- placement

test('suitability follows the terrain rules', () => {
  const t = (terrain, elevation = 0.5) => ({ terrain, elevation });
  const ring = (terrain, elevation = 0.5) => Array.from({ length: 6 }, () => t(terrain, elevation));
  const zero = { ruins: 0, camp: 0, chest: 0, shrine: 0, cave: 0 };
  assert.deepEqual(poiSuitability(t('shallowWater'), ring('grassland')), zero, 'never in water');
  assert.deepEqual(poiSuitability(t('mountains'), ring('rocky')), zero, 'never on impassable ground');
  // Caves only at the foot of mountains, on rocky ground or hills.
  assert.equal(poiSuitability(t('rocky'), ring('rocky')).cave, 0);
  assert.ok(poiSuitability(t('rocky'), [t('mountains'), ...ring('rocky').slice(1)]).cave > 1);
  assert.equal(poiSuitability(t('grassland'), [t('mountains'), ...ring('grassland').slice(1)]).cave, 0);
  // Camps want water nearby.
  const dry = poiSuitability(t('grassland'), ring('grassland')).camp;
  const wet = poiSuitability(t('grassland'), [t('shallowWater'), ...ring('grassland').slice(1)]).camp;
  assert.ok(wet > dry * 3);
  // Ruins favour high ground: a hilltop scores more than a hollow.
  assert.ok(poiSuitability(t('hills', 0.7), ring('hills', 0.6)).ruins > poiSuitability(t('hills', 0.5), ring('hills', 0.6)).ruins);
  // Shrines favour forest clearings.
  assert.ok(poiSuitability(t('grassland'), ring('forest')).shrine > poiSuitability(t('grassland'), ring('grassland')).shrine);
});

test('placement: deterministic, terrain-appropriate, spaced, off nodes and clear of the sanctuary', () => {
  const a = createWorld('everwake', 40);
  assert.deepEqual(a.pois, createWorld('everwake', 40).pois, 'same seed, same POIs');
  assert.notDeepEqual(createWorld('other-seed', 40).pois, a.pois, 'another seed differs');
  for (const seed of ['everwake', 'shore-42', 'island-133', 'mossy fen 12']) {
    const w = createWorld(seed, 40);
    for (const p of w.pois) {
      const t = w.tileAt(p);
      // W13: gated sites stand in deep water or among mountains, reached only with a tool.
      // (The pass stands in the rim wall and is reached by its stair, with no tool.)
      if (p.type === 'pass') {
        assert.deepEqual({ q: p.q, r: p.r }, w.pass.at);
        assert.ok(t.terrain === 'mountains' && w.isRim(p) && !isGated(w, p), `${seed}: the pass is in the rim wall, and can be walked to`);
        continue;
      }
      const gated = ['deepWater', 'mountains'].includes(t.terrain);
      if (gated) assert.ok(isGated(w, p) && hexDistance(p, w.sanctuary) >= TIERS[1].from, `${seed} ${hexKey(p)} gated, beyond the Inner Wilds`);
      else assert.ok(TERRAIN[t.terrain].walkable && t.terrain !== 'shallowWater', `${seed} ${hexKey(p)} on dry land`);
      assert.equal(w.resourceAt(p), null, 'never on a resource node');
      assert.ok(hexDistance(p, w.sanctuary) >= SANCTUARY_CLEARANCE, 'clear of the sanctuary');
      assert.equal(w.poiAt(p), p);
      if (p.type === 'lair') assert.equal(p.name, countryDef(p.country).lair);
      else assert.ok((p.great ? POI_TYPES[p.type].great.names : POI_TYPES[p.type].names).includes(p.name));
      const [lo, hi] = POI_TYPES[p.type].uses;
      assert.ok(p.uses >= lo && p.uses <= hi);
      if (p.type === 'cave' && !gated) {
        assert.ok(['rocky', 'hills'].includes(t.terrain) && hexNeighbors(p).some((n) => w.tileAt(n)?.terrain === 'mountains'),
          `${seed} cave ${hexKey(p)} at a mountain foot`);
      }
      for (const o of w.pois) {
        if (o === p) continue;
        const d = hexDistance(o, p);
        assert.ok(d >= MIN_SPACING, `${seed}: ${hexKey(o)} and ${hexKey(p)} ${d} apart`);
        if (o.type === p.type) assert.ok(d >= SAME_TYPE_SPACING, `${seed}: two ${p.type} ${d} apart`);
      }
    }
  }
});

test('placement: every type appears, in plausible numbers, across seeds', () => {
  const totals = Object.fromEntries(POI_TYPE_IDS.map((id) => [id, 0]));
  for (let i = 0; i < 20; i++) {
    const w = createWorld(`poi-${i}`, 40);
    assert.ok(w.pois.length >= 30 && w.pois.length <= 75, `poi-${i}: ${w.pois.length} POIs`);
    const types = new Set(w.pois.map((p) => p.type));
    assert.ok(types.size >= 4, `poi-${i}: ${[...types].join(', ')}`);
    for (const p of w.pois) totals[p.type]++;
  }
  for (const id of POI_TYPE_IDS) {
    if (id === 'pass') assert.equal(totals[id], 20, 'one pass in every world');
    else assert.ok(totals[id] >= 40, `${id}: ${totals[id]} over 20 seeds`);
  }
});

test('placement does not depend on how far the cell scan reaches', () => {
  const w = createWorld('everwake', 40);
  const indexOf = (h) => (w.has(h) ? (h.r + 40) * 81 + (h.q + 40) : -1);
  const wider = placePois(w.seedNumber, {
    radius: 60, has: w.has, isRim: w.isRim, tileAt: w.tileAt, isWalkable: w.isWalkable, resourceAt: w.resourceAt, indexOf, sanctuary: w.sanctuary,
    pass: w.pass.at, stair: w.pass.stair, onStair: (h) => w.pass.stair.some((s) => s.q === h.q && s.r === h.r),
  });
  assert.deepEqual(wider.pois, w.pois.filter((p) => p.type !== 'anomaly')); // W11: hearts are placed with their fields
});

test('ruins of every size: a ring of one to six hexes in a row, on open dry ground; the great ones far enough out and always held', () => {
  let great = 0;
  let small = 0;
  let bare = 0;
  const sizes = new Set();
  for (const seed of ['everwake', 'shore-42', 'island-133', 'mossy fen 12']) {
    const w = createWorld(seed, 40);
    for (const p of w.pois) {
      if (p.type !== 'ruins') { assert.ok(!p.ring && !p.great, 'only ruins have a ring'); continue; }
      const ring = p.ring ?? [];
      sizes.add(ring.length);
      if (!ring.length) bare++;
      assert.ok(ring.length <= 6 && new Set(ring.map(hexKey)).size === ring.length);
      assert.equal(!!p.great, ring.length === 6, 'a great ruin is one with the whole ring');
      const round = hexNeighbors(p);
      const on = round.map((n) => ring.some((h) => hexKey(h) === hexKey(n)));
      assert.equal(on.filter(Boolean).length, ring.length, 'every ring hex is beside the ruin');
      if (ring.length && ring.length < 6) assert.equal(on.filter((x, i) => x && !on[(i + 5) % 6]).length, 1, `${seed} ${hexKey(p)}: its ring is one row`);
      for (const n of ring) {
        assert.ok(w.isWalkable(n) && w.tileAt(n).terrain !== 'shallowWater' && !w.resourceAt(n) && !w.poiAt(n), `${seed} ${hexKey(n)}: open ring`);
        assert.equal(w.ruinRingAt(n), p);
      }
      for (const n of round) if (!on[round.indexOf(n)]) assert.notEqual(w.ruinRingAt(n), p);
      if (!p.great) { small++; continue; }
      great++;
      assert.ok(hexDistance(p, w.sanctuary) >= POI_TYPES.ruins.great.from);
      assert.ok(w.enemySpawns.some((e) => e.site && e.site.q === p.q && e.site.r === p.r), `${seed}: a great ruin is held`);
    }
    assert.equal(w.ruinRingAt(w.sanctuary), null);
  }
  assert.ok(great > 0 && small > great, `some great ruins, more small ones (${great} of ${great + small})`);
  for (let n = 1; n <= 6; n++) assert.ok(sizes.has(n), `some ruin has a ring of ${n}`);
  assert.ok(bare <= 1, `hardly a ruin stands alone in its hex (${bare})`);
});

test('placement golden fingerprint (bump POI_LAYOUT_VERSION if this changes on purpose)', () => {
  const w = createWorld('everwake', 40);
  assert.equal(w.poiLayoutVersion, POI_LAYOUT_VERSION);
  const fp = hashString(w.pois.map((p) => `${p.q},${p.r},${p.type},${p.name},${p.uses}`).join(';'));
  assert.equal(`${w.pois.length}:${fp}`, GOLDEN);
});
const GOLDEN = '68:1472990693'; // anomaly hearts keep clear of the packs (enemy layout 12); sparser resource nodes (10); ruins of every size (9); great ruins (8); a fifth more sites (7); W09: waystones (POI_LAYOUT_VERSION 2); W11: anomaly hearts; W13: gated sites (3); larger world (4); the pass and its waystone (5); the sanctuary by the south-west wall, waystones 1/4/6 (6)

test('finds are fixed by the seed and come from the type table', () => {
  const poi = { q: 3, r: -2, type: 'ruins' };
  for (let use = 0; use < 3; use++) {
    const f = rollFindEntry(77, poi, use);
    assert.deepEqual(f, rollFindEntry(77, poi, use), 'same seed, hex and use: same find');
    assert.ok(rowOf(POI_TYPES.ruins.finds.inner, f) >= 0);
    assert.deepEqual(rollFind(77, poi, use), lootItems(f), 'rollFind gives the items of the entry');
  }
  assert.equal(rollFind(77, { q: 0, r: 0, type: 'shrine' }, 0), null, 'shrines have no finds');
  const seen = new Set();
  for (let q = 0; q < 80; q++) seen.add(rowOf(POI_TYPES.chest.finds.inner, rollFindEntry(5, { q, r: 0, type: 'chest' }, 0)));
  assert.ok(!seen.has(-1), 'every find comes from a row');
  assert.equal(seen.size, POI_TYPES.chest.finds.inner.length, 'every chest find occurs');
});

// ---------------------------------------------------------------- map memory

test('observe lists newly seen hexes; reveal maps without sight', () => {
  const m = createMapMemory(10);
  const first = m.observe(hex(0, 0), 2);
  assert.equal(first.newly.length, 19);
  assert.equal(first.revealed, 19);
  assert.deepEqual(m.observe(hex(0, 0), 2).newly, [], 'nothing new the second time');
  const r = m.reveal(hex(5, 0), 2);
  assert.equal(r.revealed, r.newly.length);
  assert.ok(r.newly.every((h) => m.stateAt(h) === FOG.REMEMBERED), 'revealed hexes are mapped, not in sight');
  assert.equal(m.stateAt(hex(0, 0)), FOG.VISIBLE, 'reveal leaves what is in sight visible');
  assert.equal(m.knownCount, 19 + r.revealed);
  assert.equal(m.reveal(hex(5, 0), 2).revealed, 0);
});

// ---------------------------------------------------------------- discovery

test('POIs in sight at the start are discovered at turn 0', () => {
  const { world } = asciiGame(MAP);
  world.setPoi(hex(2, 0), 'chest');
  world.setPoi(hex(9, 0), 'ruins', 2);
  const game = createGame(world);
  const event = game.changes.siteEvent(hex(2, 0)).id; // W08: chests have events, drawn on discovery
  assert.deepEqual(game.log, [{ type: 'discovered', at: hex(2, 0), poi: 'chest', name: 'Test chest', from: hex(0, 0), event }]);
  assert.deepEqual(game.journal.entries, [{ turn: 0, ...game.log[0] }]);
});

test('a POI coming into sight is discovered once, logged and journalled, and does not stop a walk; a site is sighted first (W05)', () => {
  const { game, world, turns } = setup();
  world.setPoi(hex(9, 0), 'chest', 1, 'Half-buried chest');
  assert.equal(turns.perform(game, { type: 'move', to: hex(1, 0) }).interrupt, null, 'step 1: nothing new');
  // The camp is sighted from 6 hexes (W05), long before its hex is seen.
  let r = turns.perform(game, { type: 'move', to: hex(2, 0) });
  assert.deepEqual(r.events, [{ type: 'discovered', at: hex(7, 1), poi: 'camp', name: 'Cold hearth', from: hex(2, 0), sighted: true, event: game.changes.siteEvent(hex(7, 1)).id, familiar: false },
    // What the find earned is told with it (core/game.js): a place, in the Quiet.
    { type: 'insightEarned', insight: 5, wake: 0, total: game.expedition.tally.places * 5 }]);
  assert.equal(r.interrupt, null, 'a discovery is told, and the walk goes on');
  assert.deepEqual(game.journal.entries.at(-1), { turn: 2, ...r.events[0] });
  assert.match(clockText.describeEvents(r.events), /^Sighted Cold hearth \(abandoned camp\) · 6 hexes east/);
  assert.equal(game.memory.isSighted(hex(7, 1)), true);
  assert.equal(game.memory.isKnown(hex(7, 1)), false);
  for (const q of [3, 4]) assert.equal(turns.perform(game, { type: 'move', to: hex(q, 0) }).interrupt, null, `step ${q}: seeing its hex finds nothing new`);
  assert.equal(game.memory.isKnown(hex(7, 1)), true);
  // A chest is never sighted from afar: it is discovered when its hex is seen.
  r = turns.perform(game, { type: 'move', to: hex(5, 0) });
  assert.deepEqual(r.events, [{ type: 'discovered', at: hex(9, 0), poi: 'chest', name: 'Half-buried chest', from: hex(5, 0), event: game.changes.siteEvent(hex(9, 0)).id },
    { type: 'insightEarned', insight: 5, wake: 0, total: 10 }]);
  assert.equal(clockText.describeEvents(r.events), `Discovered Half-buried chest (chest) · 4 hexes east · ${EVENTS.byId[game.changes.siteEvent(hex(9, 0)).id].hint} · +5 insight`, 'its hint once it is seen (W08: chests have events)');
  // Walking on past them, or back and forth, never discovers them again.
  const before = game.journal.entries.length;
  for (const to of [hex(6, 0), hex(5, 0), hex(6, 0)]) assert.equal(turns.perform(game, { type: 'move', to }).interrupt, null);
  assert.equal(game.journal.entries.length, before);
});

test('travel walks on when a POI is sighted', () => {
  const { game, turns } = setup();
  const timer = manualTimer();
  const events = [];
  const travel = createTravel({
    step: (to) => turns.perform(game, { type: 'move', to }),
    onEvent: (e) => events.push(e),
    schedule: timer.schedule,
    cancel: timer.cancel,
  });
  const path = [1, 2, 3, 4, 5, 6].map((q) => hex(q, 0));
  travel.start(path);
  while (timer.tick()) { /* */ }
  // W05: the camp is sighted from 6 hexes, at the second step; the walk does not stop for it.
  assert.equal(game.memory.isSighted(hex(7, 1)), true);
  assert.ok(events.every((e) => e.type !== 'interrupted'));
  assert.equal(game.clock.turn, 6);
  assert.equal(events.at(-1).type, 'arrived');
  assert.deepEqual(game.player.position, hex(6, 0));
});

test('discoverIn: nearest first, only POI hexes', () => {
  const { game } = setup();
  const found = discoverIn(game, [hex(11, 2), hex(5, 2), hex(7, 1)]);
  assert.deepEqual(found.map((e) => hexKey(e.at)), ['7,1', '11,2']);
});

// ---------------------------------------------------------------- interaction

test('opening a chest without events (helpers/findsOnly.js): one turn, the seeded find, opened for good', () => {
  const { game, world, turns } = setup();
  findsOnly(game);
  const find = rollFind(world.seedNumber, world.poiAt(hex(1, 0)), 0);
  const had = { ...game.player.inventory.items };
  const r = turns.perform(game, { type: 'interact', at: hex(1, 0) });
  assert.equal(r.ok, true);
  assert.equal(r.cost, 1);
  assert.equal(game.clock.turn, 1);
  assert.deepEqual(game.player.position, hex(0, 0), 'interacting never moves you');
  assert.deepEqual(r.events, [{ type: 'interacted', at: hex(1, 0), poi: 'chest', name: 'Mossy strongbox', use: 1, left: 0, found: find },
    { type: 'insightEarned', insight: 3, wake: 0, total: 3 }]);
  for (const [id, n] of Object.entries(find)) assert.equal(countOf(game.player.inventory, id), (had[id] ?? 0) + n);
  assert.deepEqual(game.journal.entries.at(-1), { turn: 1, ...r.events[0] });
  assert.equal(poiState(game, hex(1, 0)).left, 0);
  assert.equal(world.poiAt(hex(1, 0)).uses, 1, 'the generated baseline is untouched');
  assert.deepEqual(game.changes.serialize().pois, [[1, 0, 1]]);

  // Opened: refused, and nothing changes.
  const before = snapshot(game);
  const again = turns.perform(game, { type: 'interact', at: hex(1, 0) });
  assert.deepEqual(again, { ok: false, action: { type: 'interact', at: hex(1, 0) }, reason: 'spent' });
  assert.equal(snapshot(game), before);
});

test('ruins searched before they had events (W03) hold several searches, each with its own find', () => {
  const { game, world, turns } = setup();
  for (const to of [hex(1, 0), hex(2, 0)]) turns.perform(game, { type: 'move', to });
  const poi = world.poiAt(hex(3, 0));
  game.changes.recordPoiUse(hex(3, 0), 1); // searched once, in a save from before W03
  const had = { ...game.player.inventory.items };
  const finds = [];
  for (let i = 1; i < 3; i++) {
    const r = turns.perform(game, { type: 'interact', at: hex(3, 0) });
    assert.equal(r.ok, true);
    assert.equal(r.events[0].use, i + 1);
    assert.equal(r.events[0].left, 2 - i);
    assert.deepEqual(r.events[0].found, rollFind(world.seedNumber, poi, i));
    finds.push(r.events[0].found);
  }
  assert.equal(checkInteract(game, hex(3, 0)).reason, 'spent');
  const total = {};
  for (const f of finds) for (const [id, n] of Object.entries(f)) total[id] = (total[id] ?? 0) + n;
  for (const [id, n] of Object.entries(total)) assert.equal(countOf(game.player.inventory, id), (had[id] ?? 0) + n);
  assert.equal(game.clock.turn, 4, 'two steps and two searches');
});

test('reading a shrine without events (helpers/findsOnly.js) maps the land around it and discovers what is there', () => {
  const { game, turns } = setup();
  findsOnly(game);
  assert.equal(game.memory.isKnown(hex(7, 1)), false);
  const knownBefore = game.memory.knownCount;
  const r = turns.perform(game, { type: 'interact', at: hex(0, 1) });
  assert.equal(r.ok, true);
  assert.deepEqual(r.events.map((e) => e.type), ['interacted', 'discovered', 'insightEarned']);
  assert.equal(r.events[0].revealed, game.memory.knownCount - knownBefore);
  assert.ok(r.events[0].revealed > 0);
  assert.equal(r.events[0].found, undefined);
  assert.deepEqual(r.events[1].at, hex(7, 1), 'the camp six hexes from the shrine');
  assert.equal(game.memory.stateAt(hex(7, 1)), FOG.REMEMBERED, 'mapped, not in sight');
  assert.equal(game.memory.isKnown(hex(11, 2)), false, 'the cave is beyond the shrine\'s reach');
  assert.equal(r.interrupt, null, 'knowledge, not sight: nothing to interrupt');
  assert.deepEqual(game.journal.entries.slice(-2).map((e) => [e.type, e.turn]), [['interacted', 1], ['discovered', 1]]);
  assert.match(clockText.describeEvents(r.events), /^Read Wayshrine \(shrine\): the land around is revealed \(\d+ hexes mapped\) · Discovered Cold hearth \(abandoned camp\) · 8 hexes east · Smoke rises from a camp\. · \+8 insight$/, 'bearing from where you stand, and its hint (W05); then what the turn earned');
  assert.equal(turns.perform(game, { type: 'interact', at: hex(0, 1) }).reason, 'spent');
});

test('invalid interactions cost no turn and change nothing', () => {
  const { game, turns } = setup();
  const cases = [
    [{ type: 'interact' }, 'badTarget'],
    [{ type: 'interact', at: { q: 1.5, r: 0 } }, 'badTarget'],
    [{ type: 'interact', at: hex(-5, 0) }, 'outside'],
    [{ type: 'interact', at: hex(11, 2) }, 'unexplored'],
    [{ type: 'interact', at: hex(2, 1) }, 'noPoi'],
    [{ type: 'interact', at: hex(3, 0) }, 'tooFar'],
  ];
  const before = snapshot(game);
  for (const [action, reason] of cases) {
    const r = turns.perform(game, action);
    assert.equal(r.ok, false, JSON.stringify(action));
    assert.equal(r.reason, reason, JSON.stringify(action));
  }
  assert.equal(snapshot(game), before);
});

test('interact options: own hex first, then neighbours in direction order; used-up POIs drop out', () => {
  const { game, world, turns } = setup();
  world.setPoi(hex(0, 0), 'camp', 1, 'Underfoot camp');
  const opts = interactOptions(game);
  assert.deepEqual(opts.map((o) => [hexKey(o.at), o.direction]), [['0,0', null], ['1,0', 0], ['0,1', 5]]);
  assert.ok(opts.every((o) => hexDistance(o.at, game.player.position) <= INTERACT_REACH));
  turns.perform(game, { type: 'interact', at: hex(1, 0) });
  assert.deepEqual(interactOptions(game).map((o) => hexKey(o.at)), ['0,0', '0,1']);
});

test('a used POI stays used when you leave and come back, and survives a save round trip', () => {
  const { game, turns } = setup();
  findsOnly(game); // a find, not a scene, so the walk away is not held up

  turns.perform(game, { type: 'interact', at: hex(1, 0) });
  const path = [hex(1, 0), hex(2, 0), hex(3, 0), hex(4, 0), hex(5, 0), hex(4, 0), hex(3, 0), hex(2, 0), hex(1, 0)];
  for (const to of path) assert.equal(turns.perform(game, { type: 'move', to }).ok, true, hexKey(to));
  assert.equal(poiState(game, hex(1, 0)).left, 0);
  assert.equal(checkInteract(game, hex(1, 0)).reason, 'spent');
  assert.equal(interactOptions(game).some((o) => hexKey(o.at) === '1,0'), false, 'not offered');

  const back = restoreWorldChanges(JSON.parse(JSON.stringify(game.changes.serialize())));
  assert.equal(back.ok, true);
  assert.equal(back.changes.poiUsesTaken(hex(1, 0)), 1);
});

test('world changes: POI uses are counted per hex and validated on restore', () => {
  const c = createWorldChanges();
  c.recordPoiUse(hex(2, 3));
  c.recordPoiUse(hex(2, 3), 2);
  c.recordPoiUse(hex(-4, 1));
  assert.equal(c.poiUsesTaken(hex(2, 3)), 3);
  assert.equal(c.poiUsedCount, 2);
  assert.deepEqual(c.serialize(), { version: 3, gathered: [], pois: [[-4, 1, 1], [2, 3, 3]], events: [] });
  for (const bad of [{ version: 2, gathered: [], pois: [[1, 2, 0]] }, { version: 2, gathered: [], pois: [[1, 2, 1], [1, 2, 1]] }, { version: 2, gathered: [], pois: 'x' }]) {
    assert.equal(restoreWorldChanges(bad).ok, false, JSON.stringify(bad));
  }
  assert.throws(() => c.recordPoiUse(hex(0, 0), -1), RangeError);
});

// ---------------------------------------------------------------- journal

test('journal keeps only discoveries and POI uses, and round-trips', () => {
  const j = createJournal();
  j.record([
    { type: 'dayPart', turn: 12, day: 1, part: 'afternoon' },
    { type: 'discovered', at: hex(3, 0), poi: 'ruins', name: 'Broken chapel', from: hex(0, 0) },
    { type: 'gathered', at: hex(1, 0), kind: 'deadfall', resource: 'wood', amount: 2, left: 1, total: 2 },
  ], 5);
  j.record([{ type: 'interacted', at: hex(3, 0), poi: 'ruins', name: 'Broken chapel', use: 1, left: 2, found: { stone: 3 } }], 9);
  assert.deepEqual(j.entries.map((e) => [e.turn, e.type]), [[5, 'discovered'], [9, 'interacted']]);
  const saved = JSON.parse(JSON.stringify(j.serialize()));
  const back = restoreJournal(saved);
  assert.equal(back.ok, true);
  assert.deepEqual(back.journal.serialize(), j.serialize());
  for (const bad of [
    null, { version: 2, entries: [] }, { version: 1 }, { version: 1, entries: [5] },
    { version: 1, entries: [{ turn: 1, type: 'gathered', at: hex(0, 0), poi: 'x', name: 'y' }] },
    { version: 1, entries: [{ turn: 3, type: 'discovered', at: hex(0, 0), poi: 'x', name: 'y' }, { turn: 2, type: 'discovered', at: hex(0, 0), poi: 'x', name: 'y' }] },
    { version: 1, entries: [{ turn: 1, type: 'discovered', at: { q: 'a', r: 0 }, poi: 'x', name: 'y' }] },
  ]) assert.equal(restoreJournal(bad).ok, false, JSON.stringify(bad));
});

// ---------------------------------------------------------------- text

test('every type has a button verb and readable states for each use count', () => {
  for (const id of POI_TYPE_IDS) {
    const def = POI_TYPES[id];
    for (let left = 0; left <= def.uses[1]; left++) {
      const text = P.describePoi({ poi: { type: id, name: def.names[0], uses: def.uses[1] }, def, left });
      assert.ok(!/undefined|NaN/.test(text), text);
    }
    assert.match(P.interactButton({ poi: { type: id, name: def.names[0], uses: 1 }, def, left: 1, direction: 0 }).text, /^(Search|Open|Read|Attune|Hold|Approach|Descend|Climb) \w+$/);
  }
});

test('the everwake start has a discovery in sight and POIs within a short walk', () => {
  const w = createWorld('everwake', 40);
  const game = createGame(w);
  assert.ok(game.journal.entries.length >= 1);
  assert.ok(new Set(w.pois.filter((p) => hexDistance(p, w.sanctuary) <= 12).map((p) => p.type)).size >= 3);
  // Nothing about unmapped POIs leaks: every journal entry is on a known hex, or a site sighted from afar (W05).
  for (const e of game.journal.entries) assert.ok(game.memory.isKnown(e.at) || (game.memory.isSighted(e.at) && e.sighted), e.name);
  assert.equal(hexesInRange(w.sanctuary, 4).filter((h) => w.poiAt(h)).length + game.memory.sightedHexes().length, game.journal.entries.length);
});
