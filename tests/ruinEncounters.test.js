import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { EVENTS } from '../src/data/events.js';
import { DELVE, WAKE, WORLD } from '../src/data/expeditionTuning.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { siteGuards } from '../src/systems/enemies.js';
import { chambersOf, insideLayout, tellOfEvent } from '../src/systems/interior.js';
import { eyesInDark, threatOfScene } from '../src/systems/interiorThreats.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import { doorChoices } from '../src/systems/script.js';
import { fallsAt } from '../src/systems/collapse.js';
import { sceneEvent } from '../src/systems/sites.js';
import { hexNeighbors } from '../src/world/hex.js';
import { FOG, SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { createWorld } from '../src/world/world.js';
import { interiorFigures } from '../src/render/figurePlace.js';
import { buildModel, INTERIOR_MODEL_KEYS } from '../src/render/figureModels.js';
import { ROOM_KINDS } from '../src/render/interiorRuins.js';
import { describeInsideHex } from '../src/ui/interiorText.js';
import { ICONS, roomIcon, roomImage } from '../src/ui/iconArt.js';
import { eventBannerImage } from '../src/ui/sceneBanner.js';
import { walkInside } from './helpers/interior.js';

// The ruins below are found by what they deal, not where they are (the land's layout moves): in the first of these
// worlds that deals each. `world` is the one the test under way stands in.
const SEEDS = ['everwake', 'everwake-13'];
const worlds = new Map();
const worldOf = (seed) => worlds.get(seed) ?? worlds.set(seed, createWorld(seed, WORLD.radius)).get(seed);
let world = worldOf(SEEDS[0]);
const turns = createTurnSystem({ reactions: createCombatReactions() });
const save = (game) => JSON.parse(JSON.stringify(serializeGame(game)));
const restore = (data) => restoreGame(data, { radius: WORLD.radius, makeWorld: () => world });
function resume(data) {
  const result = restore(data);
  assert.ok(result.ok, result.error);
  return result.game;
}

// Approach from the fog. The game has not picked or recorded the site's own event yet.
function enter(q, r) {
  const game = createGame(world);
  const poi = world.poiAt({ q, r });
  for (const enemy of siteGuards(game, poi)) game.enemies.kill(enemy);
  const h = hexNeighbors(poi).find((at) => world.isWalkable(at) && !game.enemies.at(at));
  game.player.position = h;
  game.memory.observe(h, SIGHT_RADIUS);
  game.memory.markWalked(h);
  const result = turns.perform(game, { type: 'interact', at: { q, r } });
  assert.ok(result.ok, result.reason);
  assert.equal(insideLayout(game).kind, 'ruin');
  return game;
}

/** The first ruin (in SEEDS' worlds, in each world's order) whose rooms, as dealt on entering from the fog, satisfy `deals(ids, game)`: `{ seed, q, r }`. */
function ruinDealing(deals) {
  for (const seed of SEEDS) {
    const w = worldOf(seed);
    for (const p of w.pois.filter((x) => x.type === 'ruins')) {
      const game = createGame(w);
      for (const enemy of siteGuards(game, p)) game.enemies.kill(enemy);
      const h = hexNeighbors(p).find((at) => w.isWalkable(at) && !game.enemies.at(at));
      if (!h) continue;
      game.player.position = h;
      game.memory.observe(h, SIGHT_RADIUS);
      game.memory.markWalked(h);
      if (turns.perform(game, { type: 'interact', at: { q: p.q, r: p.r } }).ok && insideLayout(game)?.kind === 'ruin' && deals(game.interior.ruinRooms, game)) return { seed, q: p.q, r: p.r };
    }
  }
  throw new Error('no ruin in these worlds deals that: add a seed to SEEDS');
}
const memo = (f) => { let v; return () => (v ??= f()); };
/** An old waystation: the tower stair, then the strongroom at its heart; one that comes down once its heart is resolved. */
const waystation = memo(() => ruinDealing((ids, game) => ids.length === 2 && ids[0] === 'ruinsTowerStair' && ids[1] === 'ruinsHeartStrongroom'
  && fallsAt(game.world.seedNumber, insideLayout(game), game.interior.at)));
/** Three rooms, the dry well beside a first that is not a door. */
const wellBeside = memo(() => ruinDealing((ids) => ids.length === 3 && ids[1] === 'ruinsDryWell' && !EVENTS.byId[ids[0]].puzzle));
const garden = memo(() => ruinDealing((ids) => ids[0] === 'ruinsWalledGarden'));
const wardenDoor = memo(() => ruinDealing((ids) => ids[0] === 'ruinsWardenDoor' && ids.length >= 2));
const enterAt = ({ seed, q, r }) => { world = worldOf(seed); return enter(q, r); };

const visit = (game, index) => walkInside(turns, game, insideLayout(game).chambers[index].at);
const choose = (game, option) => assert.ok(turns.perform(game, { type: 'eventChoose', option }).ok);
const figures = (game, state = FOG.VISIBLE) => interiorFigures({
  layout: insideLayout(game), chambers: chambersOf(game), site: game.interior.at,
}, { stateAt: () => state, groundY: () => 0 });

test('Old waystation shows the same map and strongroom whichever room opens first', () => {
  for (const index of [0, 1]) {
    const game = enterAt(waystation());
    const poi = world.poiAt(game.interior.at);
    const ids = ['ruinsTowerStair', 'ruinsHeartStrongroom'];
    assert.deepEqual(game.interior.ruinRooms, ids);
    const preview = chambersOf(game);
    assert.deepEqual(preview.map((c) => c.hint), ids.map((id) => EVENTS.byId[id].hint));
    assert.deepEqual(preview.map((c) => c.tell), ['patrolMap', 'strongroom']);
    assert.deepEqual(eyesInDark(game, { reach: 20 }).map((e) => e.chamber), [1]);
    assert.equal(game.changes.poiUsesTaken(poi), 0);
    assert.equal(game.changes.siteEvent(poi).id, ids[0]);
    const explored = game.expedition.tally.explored;
    walkInside(turns, game, insideLayout(game).court);
    const loaded = resume(save(game));
    const r = visit(loaded, index);
    assert.equal(r.events.find((e) => e.type === 'interacted').event, ids[index]);
    assert.equal(loaded.scene.id, ids[index]);
    assert.equal(sceneEvent(loaded).hint, preview[index].hint);
    assert.equal(sceneEvent(loaded).options.at(-1).label, 'Leave the ruins');
    assert.equal(loaded.expedition.wake, WAKE.site);
    assert.equal(loaded.changes.poiUsesTaken(poi), poi.uses);
    assert.equal(loaded.changes.siteEvent(poi).id, ids[0]);
    assert.equal(loaded.expedition.tally.explored, explored + 1);
    assert.deepEqual(loaded.expedition.tally.rooms, index ? [ids[1]] : []);
    const mid = resume(save(loaded));
    assert.deepEqual(mid.scene, loaded.scene);
    assert.deepEqual(chambersOf(mid)[1 - index], preview[1 - index]);
    if (index === 1) continue;
    choose(mid, 0); // Lift the beam. Discovering more sites must not change the heart.
    assert.deepEqual(chambersOf(mid)[1], preview[1]);
    visit(mid, 1);
    assert.equal(mid.scene.id, ids[1]);
    assert.equal(sceneEvent(mid).options.at(-1).label, 'Leave it be');
    assert.equal(mid.expedition.wake, WAKE.site + DELVE.wake);
    assert.equal(mid.expedition.tally.explored, explored + 1);
    assert.deepEqual(mid.expedition.tally.rooms, [ids[1]]);
    assert.equal(mid.interior.collapse, null);
    choose(mid, 2); // Leave only the door. This site falls as soon as its heart is resolved.
    assert.ok(mid.interior.collapse);
    assert.deepEqual(resume(save(mid)).interior.collapse, mid.interior.collapse);
  }
});

test('a side room can open before the site event without displacing it or double-counting either', () => {
  const game = enterAt(wellBeside());
  const [site, side] = game.interior.ruinRooms;
  assert.equal(side, 'ruinsDryWell');
  walkInside(turns, game, insideLayout(game).court);
  visit(game, 1);
  assert.equal(game.scene.id, side);
  choose(game, 1); // Climb down. Skip a find if there was one.
  if (game.scene?.pick) assert.ok(turns.perform(game, { type: 'eventPick', choice: null }).ok);
  assert.equal(game.scene, null);
  const wake = game.expedition.wake;
  visit(game, 0);
  assert.equal(game.scene.id, site);
  assert.equal(game.expedition.wake, wake + DELVE.wake);
  assert.deepEqual(game.expedition.tally.rooms, [side]);
  assert.deepEqual(resume(save(game)).interior.ruinRooms, game.interior.ruinRooms);
});

test('the garden has flowers, no crypt and no eyes, even after a reload from the fog', () => {
  const game = enterAt(garden());
  assert.equal(game.changes.siteEvent(game.interior.at).id, 'ruinsWalledGarden');
  const loaded = resume(save(game));
  assert.deepEqual(chambersOf(loaded), chambersOf(game));
  assert.deepEqual(eyesInDark(loaded, { reach: 20 }), []);
  const keys = figures(loaded).map((f) => f.key);
  assert.ok(keys.includes('herbBed'));
  assert.ok(!keys.includes('bonePile') && !keys.includes('sarcophagus'));
  assert.ok(!figures(loaded, FOG.UNKNOWN).some((f) => f.key === 'herbBed'));
  for (const id of ['ruinsWalledGarden', 'ruinsWardenDoor', 'ruinsStrongbox']) {
    assert.equal(threatOfScene(id, { kind: 'ruin' }), null, id);
  }
  assert.equal(threatOfScene('ruinsTrappedWolf', { kind: 'ruin' }), 'fight');
});

test('three hollows bar other rooms until the watchword is answered, and leaving keeps the door', () => {
  const game = enterAt(wardenDoor());
  const poi = game.interior.at;
  const { answer, ring } = doorChoices(game, poi);
  const rooms = chambersOf(game);
  assert.equal(rooms[0].tell, 'warden');
  assert.equal(rooms[0].ring, ring);
  const layout = insideLayout(game);
  assert.ok(layout.isWalkable(rooms[0].at));
  for (const room of rooms.slice(1)) {
    assert.ok(room.warded);
    assert.ok(room.hexes.every((h) => !layout.isWalkable(h)));
    assert.match(describeInsideHex(layout, rooms, room.at), /three hollows/);
  }
  assert.deepEqual(eyesInDark(game, { reach: 20 }), []);
  assert.ok(figures(game).some((f) => f.key === 'wardChain'));
  visit(game, 0);
  const retry = resume(save(game));
  choose(retry, 4);
  assert.equal(retry.interior, null);
  assert.equal(retry.changes.poiUsesTaken(poi), 0);
  choose(game, answer);
  assert.ok(chambersOf(game).every((c) => !c.warded && insideLayout(game).isWalkable(c.at)));
  assert.ok(!figures(game).some((f) => f.key === 'wardChain'));
  assert.deepEqual(resume(save(game)).interior.ruinRooms, game.interior.ruinRooms);
});

test('saves without a plan retain a displaced opening scene and fill in only the untouched rooms', () => {
  const at = waystation();
  const game = enterAt(at);
  const old = save(game);
  delete old.interior.ruinRooms;
  const { changes } = old.zones.firstLand;
  changes.events = changes.events.filter(([q, r]) => q !== at.q || r !== at.r);
  const fresh = resume(old);
  assert.equal(fresh.changes.siteEvent(fresh.interior.at).id, fresh.interior.ruinRooms[0]);
  assert.deepEqual(resume(save(fresh)).interior.ruinRooms, fresh.interior.ruinRooms);
  visit(game, 1);
  const mid = save(game);
  delete mid.interior.ruinRooms;
  // In the original game the site event occupied whichever room was stepped into first.
  mid.interior.opened[0][1] = mid.scene.id = mid.scene.delve.seen[0] = 'ruinsTowerStair';
  mid.expedition.tally.rooms = [];
  const loaded = resume(mid);
  assert.equal(loaded.scene.id, 'ruinsTowerStair');
  assert.equal(loaded.interior.ruinRooms[1], 'ruinsTowerStair');
  assert.notEqual(loaded.interior.ruinRooms[0], 'ruinsTowerStair');
  assert.deepEqual(resume(save(loaded)).interior.ruinRooms, loaded.interior.ruinRooms);
});

test('ruin plans reject missing, repeated, misplaced or impossible scenes', () => {
  const game = enterAt(wellBeside());
  const [a, b, heart] = game.interior.ruinRooms;
  for (const bad of [null, [], [a, heart], [a, a, heart], [a, null, heart], [b, a, heart], [a, heart, b],
    [a, 'laterRival', heart], [a, 'ruinsStrongbox', heart], [a, 'ruinsSealedVault', heart], [a, 'ruinsWardenDoor', heart],
    [a, 'ruinsDrownedChapel', heart], [a, 'constructor', heart]]) {
    const data = save(game);
    data.interior.ruinRooms = bad;
    assert.equal(restore(data).ok, false, JSON.stringify(bad));
  }
  visit(game, 1);
  const data = save(game);
  data.interior.ruinRooms[1] = 'ruinsTowerStair';
  assert.equal(restore(data).ok, false);
});

test('every ruin encounter has explicit illustration and room art, including the vault and barred cell', () => {
  const scenes = EVENTS.list.filter((d) => d.sites.includes('ruins'));
  for (const d of scenes) {
    assert.ok(d.tell && d.hint, d.id);
    assert.equal(tellOfEvent(d.id, { kind: 'ruin', heart: d.heart }), d.tell);
    const url = eventBannerImage(d.id) ?? roomImage(d.id);
    assert.ok(url && existsSync(new URL(url)), d.id);
    assert.notEqual(roomIcon(d.id), ICONS.room(), d.id);
    assert.doesNotMatch(roomIcon(d.id), /undefined|NaN/, d.id);
    if (!d.manual && !d.followUp) assert.ok(ROOM_KINDS[d.tell]?.model, d.id);
  }
});

test('a full ruin has one heart, no repeated rooms and no early visits by later-expedition characters', () => {
  world = worldOf(SEEDS[0]);
  for (const { q, r } of world.pois.filter((p) => p.type === 'ruins' && p.great)) {
    const game = enter(q, r);
    const ids = game.interior.ruinRooms;
    assert.equal(new Set(ids).size, ids.length);
    for (const room of chambersOf(game)) {
      const event = EVENTS.byId[ids[room.index]];
      assert.equal(!!event.heart, room.heart, event.id);
      assert.equal(event.tell, room.tell);
      assert.ok((event.minExpedition ?? 1) <= game.expedition.number, event.id);
    }
  }
});

test('room carvings stand on the paving and only the occupied room shows its residents', () => {
  const models = Object.values(ROOM_KINDS).map((d) => d.model).filter((key) => key && !key.startsWith('player:'));
  for (const key of [...models, 'cellShelf', 'wardChain', 'wardenSlabInner', 'wardenSlabMiddle']) {
    assert.ok(INTERIOR_MODEL_KEYS.includes(key), key);
    const model = buildModel(key);
    const pos = model.getAttribute('position');
    assert.ok(pos.count > 0 && pos.array.every(Number.isFinite), key);
    model.computeBoundingBox();
    const { min, max } = model.boundingBox;
    assert.ok(Math.abs(min.y) < 0.025 && max.y < 1.4, key);
    assert.ok([min.x, max.x, min.z, max.z].every((v) => Math.abs(v) < 0.86), key);
    model.dispose();
  }
  const game = enterAt(waystation());
  const layout = insideLayout(game);
  for (const [tell, actors] of Object.entries({ sentry: ['skeleton'], watch: ['skeleton', 'husk'], wolf: ['wolf'], stranger: ['player:slate:amber'] })) {
    const show = (opened) => interiorFigures({
      layout, chambers: [{ ...layout.chambers[0], opened, tell }],
    }, { groundY: () => 0, stateAt: () => FOG.VISIBLE }).filter((f) => actors.includes(f.key)).map((f) => f.key);
    assert.deepEqual(show(false), actors);
    assert.deepEqual(show(true), []);
  }
});
