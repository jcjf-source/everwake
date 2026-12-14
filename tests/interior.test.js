/**
 * Being inside a cave (systems/interior.js, a prototype): going in, walking,
 * coming out, and the save made inside.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/world/world.js';
import { createGame } from '../src/core/game.js';
import { hexDistance, hexEquals, hexNeighbors } from '../src/world/hex.js';
import { findPath } from '../src/world/pathfinding.js';
import { serializeGame, restoreGame, SAVE_VERSION } from '../src/systems/persistence.js';
import {
  checkEnter, enterInterior, interiorStep, leaveInterior, interiorLayout, chambersEntered, INTERIOR_SIGHT,
} from '../src/systems/interior.js';
import { INTERIOR_LAYOUT_VERSION } from '../src/world/interiorGen.js';
import { roomsOf } from '../src/systems/sites.js';

const R = 40;
const world = createWorld('everwake', R);
const opts = { radius: R, makeWorld: () => world };
const save = (game) => serializeGame(game, { savedAt: 'x' });
const reload = (data) => restoreGame(JSON.parse(JSON.stringify(data)), opts);

/** A new game with the wanderer standing on a cave's hex (one that can be stood on, with no enemy on it). */
function gameAtCave() {
  const game = createGame(world);
  const cave = world.pois.find((p) => p.type === 'cave' && world.isWalkable(p) && !game.enemies.at(p));
  assert.ok(cave, 'the world has a cave that can be stood on');
  game.player.position = { q: cave.q, r: cave.r };
  return { game, cave };
}

/** Walk the wanderer inside to `to`, step by step. */
function walkTo(game, to) {
  const layout = interiorLayout(game, game.interior.at);
  const way = findPath(game.interior.position, to, { costOf: (h) => (layout.isWalkable(h) ? 1 : Infinity) });
  assert.ok(way.found);
  return way.path.slice(1).map((h) => { const r = interiorStep(game, h); assert.ok(r.ok, r.reason); return r; });
}

test('a new game is not inside anything, and its save is the save it always was', () => {
  const game = createGame(world);
  assert.equal(game.interior, null);
  const data = save(game);
  assert.equal('interior' in data, false, 'a save made on the map has no interior part');
  assert.equal(data.version, SAVE_VERSION);
  const back = reload(data);
  assert.ok(back.ok, back.error);
  assert.equal(back.game.interior, null);
});

test('a cave is entered from its hex or beside it, and only a cave', () => {
  const { game, cave } = gameAtCave();
  const layout = interiorLayout(game, cave);
  assert.equal(layout.rooms, roomsOf(game, cave));
  assert.equal(interiorLayout(game, cave), layout, 'the layout is made once');
  assert.equal(interiorLayout(game, world.sanctuary), null);
  const ruin = world.pois.find((p) => p.type === 'ruins');
  assert.deepEqual(checkEnter(game, ruin), { ok: false, reason: 'noInterior' });

  const home = { ...game.player.position };
  game.player.position = { q: world.sanctuary.q, r: world.sanctuary.r };
  assert.deepEqual(checkEnter(game, cave), { ok: false, reason: 'tooFar' });
  game.player.position = home;

  assert.deepEqual(enterInterior(game, cave), { ok: true });
  assert.ok(hexEquals(game.interior.position, layout.mouth));
  assert.deepEqual(game.interior.at, { q: cave.q, r: cave.r });
  assert.deepEqual(game.player.position, home, 'the wanderer stays where they were on the world map');
  assert.ok(game.interior.memory.isWalked(layout.mouth));
  assert.ok(game.interior.memory.isVisible(layout.mouth));
  assert.deepEqual(checkEnter(game, cave), { ok: false, reason: 'alreadyInside' });
  assert.deepEqual(chambersEntered(game), []);
});

test('steps inside are to floor beside the wanderer; the way out is from the mouth', () => {
  const { game, cave } = gameAtCave();
  assert.deepEqual(interiorStep(game, { q: 0, r: 0 }), { ok: false, reason: 'notInside' });
  assert.deepEqual(leaveInterior(game), { ok: false, reason: 'notInside' });
  enterInterior(game, cave);
  const layout = interiorLayout(game, cave);
  const rock = hexNeighbors(layout.mouth).find((h) => !layout.isWalkable(h));
  assert.deepEqual(interiorStep(game, rock), { ok: false, reason: 'blocked' });
  assert.deepEqual(interiorStep(game, layout.chambers[0].at), { ok: false, reason: 'notAdjacent' });

  const steps = walkTo(game, layout.chambers[0].at);
  const into = steps.find((s) => s.chamber === 0);
  assert.ok(into.first, 'the first step into a chamber says so');
  assert.deepEqual(chambersEntered(game), [0]);
  assert.ok(hexDistance(game.interior.position, layout.mouth) > 0);
  assert.deepEqual(leaveInterior(game), { ok: false, reason: 'notAtMouth' });
  // What is far from the wanderer is remembered, not seen.
  if (hexDistance(game.interior.position, layout.mouth) > INTERIOR_SIGHT) assert.ok(!game.interior.memory.isVisible(layout.mouth));
  assert.ok(game.interior.memory.isKnown(layout.mouth));

  walkTo(game, layout.chambers.at(-1).at);
  assert.equal(chambersEntered(game).at(-1), layout.rooms - 1);
  walkTo(game, layout.mouth);
  assert.deepEqual(leaveInterior(game), { ok: true });
  assert.equal(game.interior, null);
});

test('a save made inside a cave loads, and is the same save again', () => {
  const { game, cave } = gameAtCave();
  enterInterior(game, cave);
  const layout = interiorLayout(game, cave);
  walkTo(game, layout.chambers[0].at);
  const data = save(game);
  assert.equal(data.interior.version, INTERIOR_LAYOUT_VERSION);
  assert.deepEqual(data.interior.at, [cave.q, cave.r]);
  const back = reload(data);
  assert.ok(back.ok, back.error);
  assert.deepEqual(save(back.game), data);
  assert.deepEqual(back.game.interior.position, game.interior.position);
  assert.deepEqual(chambersEntered(back.game), [0]);
  // What is in sight is in sight again, and the copy walks on as the original does.
  assert.ok(back.game.interior.memory.isVisible(back.game.interior.position));
  const next = hexNeighbors(game.interior.position).find(layout.isWalkable);
  assert.deepEqual(interiorStep(back.game, next), interiorStep(game, next));
  assert.deepEqual(save(back.game), save(game));
});

test('a damaged save made inside a cave is refused with a reason', () => {
  const { game, cave } = gameAtCave();
  enterInterior(game, cave);
  const layout = interiorLayout(game, cave);
  walkTo(game, layout.chambers[0].at);
  const good = save(game);
  const rock = layout.cells.find((h) => !layout.isWalkable(h));
  const unwalked = layout.floor.find((h) => !game.interior.memory.isWalked(h));
  const cases = [
    [(i) => { i.version += 1; }, /laid out differently/],
    [(i) => { i.at = [world.sanctuary.q, world.sanctuary.r]; }, /not there/],
    // (The wanderer far from the cave on the world map.)
    [(i, data) => { data.player.position = { q: world.sanctuary.q, r: world.sanctuary.r }; }, /out of reach/],
    [(i) => { i.position = [rock.q, rock.r]; }, /in the rock/],
    [(i) => { i.position = [unwalked.q, unwalked.r]; }, /not walked/],
    [(i) => { i.position = 'here'; }, /malformed/],
    [(i) => { i.memory.radius += 1; }, /inside the cave/],
    [(i) => { i.memory.sighted = [[0, 0]]; }, /sighted/],
  ];
  for (const [damage, reason] of cases) {
    const data = JSON.parse(JSON.stringify(good));
    damage(data.interior, data);
    const back = reload(data);
    assert.equal(back.ok, false);
    assert.match(back.error, reason);
  }
  const whole = JSON.parse(JSON.stringify(good));
  whole.interior = null;
  assert.match(reload(whole).error, /malformed/);
  // Between expeditions no one is inside a cave.
  const ended = JSON.parse(JSON.stringify(good));
  ended.expedition.status = 'ended';
  assert.equal(reload(ended).ok, false);
});
