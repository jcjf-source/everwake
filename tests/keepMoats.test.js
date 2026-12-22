/** Two of the three keeps lie behind a lake and mountains (world/keepMoats.js), and older saves fit the change (systems/saveMoats.js). */
import { test } from 'node:test';
import { singleWorldSave } from './helpers/saves.js';
import assert from 'node:assert/strict';
import { createWorld, floodWalkable } from '../src/world/world.js';
import { keeperSites } from '../src/world/enemyPlacement.js';
import { hexDistance, hexKey, hexesInRange, hexNeighbors } from '../src/world/hex.js';
import { WORLD } from '../src/data/expeditionTuning.js';
import { TERRAIN } from '../src/data/terrain.js';
import { LEAD, LEAD_IDS } from '../src/data/leads.js';
import { createGame } from '../src/core/game.js';
import { groundOf } from '../src/systems/tools.js';
import { keepersOf } from '../src/systems/keepers.js';
import { needsOf, poiState } from '../src/systems/pois.js';
import { startBattle } from '../src/systems/battleFlow.js';
import { rewardTierOf } from '../src/systems/sites.js';
import { tierOf } from '../src/world/tiers.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import { describePoi } from '../src/ui/poiText.js';
import { atlasPlaces } from '../src/ui/atlas.js';

const R = WORLD.radius;
const worlds = new Map();
const worldFor = (seed) => worlds.get(seed) ?? worlds.set(seed, createWorld(seed, R)).get(seed);
const opts = { radius: R, makeWorld: worldFor };
const copy = (x) => JSON.parse(JSON.stringify(x));
/** Can the keep be used from ground reached over `open`? */
const reaches = (w, keep, open) => {
  const home = new Set(floodWalkable(w.sanctuary, open).map(hexKey));
  return hexesInRange(keep, 1).some((h) => home.has(hexKey(h)));
};
const withTool = (w, ...terrains) => (h) => w.isWalkable(h) || (!w.isRim(h) && terrains.includes(w.tileAt(h)?.terrain));
/** A save of `game` as terrain 5 made it. */
const before = (game) => { const d = singleWorldSave(copy(serializeGame(game, { savedAt: 'x' }))); d.world.versions.terrain = 5; return d; };
const moatOf = (w, tool) => w.moats.find((m) => m.tool === tool);

test('the first keep is open; one of the others takes the Raft and one the Picks, and neither takes both', () => {
  // (48 and 137: a keep natural mountains already shut in. 86 and 124: one against the rim.)
  for (const seed of ['everwake', 'shore-42', 'a', 'probe-48', 'probe-86', 'probe-124', 'probe-137']) {
    const w = worldFor(seed);
    const keeps = keeperSites(w.seedNumber, w);
    assert.deepEqual(w.moats.map((m) => m.tool).sort(), ['picks', 'raft'], seed);
    assert.deepEqual(w.moats.map((m) => hexKey(m.keep)), keeps.slice(1).map(hexKey), seed);
    assert.ok(reaches(w, keeps[0], w.isWalkable), `${seed}: the first is open`);
    for (const m of w.moats) {
      assert.ok(!reaches(w, m.keep, w.isWalkable), `${seed}: shut`);
      assert.ok(reaches(w, m.keep, withTool(w, m.terrain)), `${seed}: ${m.tool} is enough`);
      assert.ok(!reaches(w, m.keep, withTool(w, m.terrain === 'mountains' ? 'deepWater' : 'mountains')), `${seed}: only ${m.tool}`);
      assert.ok(m.hexes.length > 12, `${seed}: more than a bare ring`);
      for (const h of m.hexes) {
        assert.equal(w.tileAt(h).terrain, m.terrain);
        assert.ok(!w.poiAt(h) && !w.resourceAt(h) && !w.isRim(h));
      }
    }
    assert.ok(w.enemySpawns.every((e) => w.isWalkable(e)), `${seed}: every beast stands on open ground`);
    for (const x of w.wonders) assert.ok(hexNeighbors(x.at).every((h) => w.isWalkable(h) && !w.moatAt(h)), `${seed}: a Wildsong ground is clear`);
  }
});

test('a keep says what it needs until the tool is made, and pays no more for being hard to reach', () => {
  const w = worldFor('everwake');
  const game = createGame(w);
  const { keep } = moatOf(w, 'raft');
  assert.deepEqual(needsOf(game, keep), { needs: 'raft' });
  assert.match(describePoi(poiState(game, keep)), /on an island, needs the Raft/);
  assert.ok(atlasPlaces(game).some((p) => p.kind === 'keep' && /needs Raft/.test(p.type)));
  assert.equal(rewardTierOf(game, { at: keep }), tierOf(w, keep));
  game.progress.research = { raft: 1 };
  assert.deepEqual(needsOf(game, keep), {});
  assert.deepEqual(needsOf(game, keeperSites(w.seedNumber, w)[0]), {});
});

test('a wanderer shut in without the tool can cross out, and not back in', () => {
  const w = worldFor('everwake');
  for (const m of w.moats) {
    const game = createGame(w);
    assert.equal(groundOf(game), w);
    game.player.position = hexNeighbors(m.keep).find(w.isWalkable);
    const out = floodWalkable(game.player.position, groundOf(game).isWalkable);
    const outside = out.find((h) => !w.moatAt(h));
    assert.ok(outside, m.tool);
    game.player.position = outside;
    assert.equal(groundOf(game), w);
  }
});

test('a save from before loads in place: the map, the expedition and everything held are kept', () => {
  const w = worldFor('everwake');
  const m = moatOf(w, 'raft');
  const game = createGame(w);
  game.progress.insight = 77;
  game.memory.reveal?.(m.keep, 3);
  const fallen = keepersOf(game).find((k) => hexKey(k.site) === hexKey(m.keep));
  fallen.health = 0;
  const data = before(game);
  // The wanderer beside the keep, a beast and a lead where the lake is, gathers from a node it covers, and a body on the island.
  const inside = hexNeighbors(m.keep).find((h) => w.isWalkable(h) && hexKey(h) !== hexKey(fallen.position));
  data.player.position = inside;
  const beast = data.enemies.list.find(([id, , , hp]) => hp > 0 && !w.enemySpawns[id].site);
  [beast[1], beast[2]] = [m.hexes[0].q, m.hexes[0].r];
  data.changes.gathered.push([m.hexes[1].q, m.hexes[1].r, 1]);
  data.progress.leads.push({ id: LEAD_IDS[0], at: { ...m.hexes[2] }, centre: { ...m.hexes[2] }, radius: LEAD.radius, found: 1, revealed: false, done: false });
  data.progress.remains.push({ at: { q: m.keep.q, r: m.keep.r }, expedition: 1, items: { wood: 2 }, equipped: {}, relics: [], insight: 3 });
  const kept = copy(data);
  const r = restoreGame(data, opts);
  assert.ok(r.ok, r.error);
  assert.equal(r.carried, undefined, 'not carried over: loaded as it was');
  assert.deepEqual(data, kept, 'the save itself is not touched');
  const g = r.game;
  assert.equal(g.progress.insight, 77);
  assert.equal(g.expedition.number, game.expedition.number);
  assert.equal(g.memory.knownCount >= game.memory.knownCount, true);
  assert.deepEqual(g.player.position, inside);
  assert.equal(g.enemies.list.find((e) => e.id === fallen.id).health, 0);
  for (const h of [g.enemies.list.find((e) => e.id === beast[0]).position, g.zoneProgress.leads[0].at, g.zoneProgress.remains[0].at]) {
    assert.ok(w.isWalkable(h) && !w.moatAt(h));
  }
  assert.ok(hexDistance(g.zoneProgress.leads[0].at, g.zoneProgress.leads[0].centre) < LEAD.radius);
  assert.equal(g.changes.gatheredCount, 0);
  const again = restoreGame(copy(serializeGame(g)), opts);
  assert.ok(again.ok, again.error);
});

test('a lead with no open ground in its circle moves with its circle, done or not', () => {
  // (86: the lake runs along the rim, with nothing open left in reach of this circle.)
  const w = worldFor('probe-86');
  for (const done of [false, true]) {
    const data = before(createGame(w));
    data.progress.leads.push({ id: LEAD_IDS[0], at: { q: -80, r: 77 }, centre: { q: -80, r: 78 }, radius: LEAD.radius, found: 1, revealed: done, done });
    const r = restoreGame(data, opts);
    assert.ok(r.ok, r.error);
    assert.equal(r.carried, undefined);
    const [lead] = r.game.zoneProgress.leads;
    assert.ok(reaches(w, lead.at, w.isWalkable) && !w.moatAt(lead.at));
    assert.ok(hexDistance(lead.at, lead.centre) < LEAD.radius);
  }
});

test('a fight where the lake is now is let go, and the expedition goes on', () => {
  const w = worldFor('everwake');
  const m = moatOf(w, 'raft');
  // As it was: the same world with open grassland there.
  const was = Object.create(w, {
    isWalkable: { value: (h) => w.isWalkable(h) || !!w.moatAt(h) },
    tileAt: { value: (h) => (w.moatAt(h) ? { ...w.tileAt(h), terrain: 'grassland' } : w.tileAt(h)) },
  });
  const game = createGame(was);
  game.progress.insight = 12;
  game.player.position = { ...m.hexes[0] };
  const at = hexNeighbors(m.hexes[0]).find((h) => m.hexes.some((x) => hexKey(x) === hexKey(h)) && !game.enemies.at(h));
  const foe = game.enemies.add('wolf', at, undefined, { transient: true });
  startBattle(game, [foe]);
  assert.ok(game.battle);
  const r = restoreGame(before(game), opts);
  assert.ok(r.ok, r.error);
  assert.equal(r.carried, undefined);
  assert.equal(r.game.battle, null);
  assert.equal(r.game.expedition.status, 'active');
  assert.equal(r.game.progress.insight, 12);
  const beast = r.game.enemies.list.find((e) => e.id === foe.id);
  assert.ok(w.isWalkable(beast.position) && !w.moatAt(beast.position) && beast.health <= beast.maxHealth);
});

test('open ground a barrier cuts off counts as shut in: its sites name the tool, and one standing there can get out', () => {
  const w = worldFor('probe-162');
  const m = w.moats.find((x) => x.pocket.length);
  const site = m.pocket.find((h) => w.poiAt(h));
  const game = createGame(w);
  assert.deepEqual(needsOf(game, site), { needs: m.tool });
  game.player.position = { ...m.pocket.find((h) => !w.poiAt(h)) };
  assert.ok(floodWalkable(game.player.position, groundOf(game).isWalkable).some((h) => !w.moatAt(h)));
});

test('where something under way no longer fits, what was earned is carried over; a broken save is still refused', () => {
  const w = worldFor('everwake');
  const game = createGame(w);
  game.progress.insight = 40;
  const data = before(game);
  data.scene = { at: { ...moatOf(w, 'raft').hexes[0] }, id: 'nothing', step: 0, stage: 'choose', after: null, pick: null };
  const r = restoreGame(data, opts);
  assert.ok(r.ok, r.error);
  assert.ok(r.carried);
  assert.equal(r.game.progress.insight, 40);
  const bad = before(game);
  bad.progress.insight = -1;
  assert.equal(restoreGame(bad, opts).ok, false);
  const older = before(game);
  older.world.versions.terrain = 4;
  assert.equal(restoreGame(older, opts).ok, false);
});

test('the two terrains are walls without a tool', () => {
  for (const id of ['deepWater', 'mountains']) assert.ok(!TERRAIN[id].walkable);
});
