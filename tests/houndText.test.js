/**
 * The Hound in words (ui/houndText.js): what its coming says, the sign of being hunted, where its mark
 * goes; its first-time hint (ui/hintText.js); and the rules those lean on (systems/hound.js houndOf, primeHound).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asciiGame } from './helpers/asciiMap.js';
import { hex, hexDistance } from '../src/world/hex.js';
import { createTurnSystem, createGame } from '../src/core/game.js';
import { createWorld } from '../src/world/world.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { houndOf, primeHound, houndThreshold } from '../src/systems/hound.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { houndArrival, huntedSign, houndMark, HUNTED_CLOSE } from '../src/ui/houndText.js';
import { HINTS, hintsFor } from '../src/ui/hintText.js';
import { worldSounds } from '../src/ui/worldFx.js';
import { SOUND_NAMES } from '../src/audio/sfx.js';
import { HOUND } from '../src/data/expeditionTuning.js';

const ROW = '. . . . . . . . . . . . . . . . . . . .';
const MAP = ['S . . . . . . . . . . . . . . . . . . .', ...Array(11).fill(ROW)];
function setup({ at = hex(10, 6) } = {}) {
  const { game, world } = asciiGame(MAP);
  for (const e of game.enemies.list) game.enemies.kill(e);
  game.player.position = at;
  game.memory.observe(at, 4);
  game.clock.turn = 5;
  return { game, world, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}

test('its coming says that something hunts you, what, and where', () => {
  const a = houndArrival({ type: 'houndCame', at: hex(6, 6), distance: 4 }, hex(10, 6));
  assert.deepEqual(a, {
    kicker: 'The Wake has called something', title: 'Something is hunting you',
    line: 'A Hound has your scent. It will not stop.', where: '4 hexes off, to the west', button: 'Go on',
  });
  assert.equal(houndArrival({ at: hex(10, 2), distance: 4, heart: true }, hex(10, 6)).kicker, 'The Heart has called something');
  assert.equal(houndArrival({ at: hex(10, 5) }, hex(10, 6)).where, '1 hex off, to the north-west', 'the distance is counted when the event has none');
  assert.equal(houndArrival({ at: hex(1, 1), distance: 5 }).where, '5 hexes off', 'with nowhere to tell it from, no bearing');
  // The game's voice: plain, short, no exclamation marks.
  for (const s of Object.values(a)) assert.ok(!/!/.test(s) && s.length <= 44, s);
});

test('the sign: hunted, how far and which way; it beats when the Hound is close, and says when it waits', () => {
  assert.equal(huntedSign({ hound: null, player: hex(0, 0) }), null, 'nothing hunts you');
  const far = huntedSign({ hound: hex(4, 6), player: hex(10, 6) });
  assert.equal(far.text, 'Hunted · the Hound, 6 hexes west');
  assert.deepEqual([far.distance, far.close, far.waiting], [6, false, false]);
  assert.match(far.full, /^A Hound is hunting you, 6 hexes off to the west\. It never gives up: get home to the sanctuary, or fight it$/);
  const near = huntedSign({ hound: hex(10 + HUNTED_CLOSE, 6), player: hex(10, 6) });
  assert.equal(near.text, `Hunted · the Hound, ${HUNTED_CLOSE} hexes east`);
  assert.equal(near.close, true);
  assert.equal(huntedSign({ hound: hex(10 + HUNTED_CLOSE + 1, 6), player: hex(10, 6) }).close, false);
  assert.equal(huntedSign({ hound: hex(11, 6), player: hex(10, 6) }).text, 'Hunted · the Hound is on you');
  // On sanctuary ground it can't follow, and in a cave it waits at the mouth: no beat, and it is said.
  const ward = huntedSign({ hound: hex(12, 6), player: hex(10, 6), ward: true });
  assert.equal(ward.text, 'The Hound waits beyond sanctuary ground');
  assert.deepEqual([ward.close, ward.waiting], [false, true]);
  assert.match(ward.full, /can’t follow you onto sanctuary ground\. It waits 2 hexes off, to the east/);
  const inside = huntedSign({ hound: hex(11, 6), player: hex(10, 6), inside: true });
  assert.equal(inside.text, 'Hunted · the Hound waits outside');
  assert.deepEqual([inside.close, inside.waiting], [false, true]);
  // One line on a phone (about 40 characters at the Wake bar's size), however far and whichever way.
  for (let d = 1; d <= 12; d++) {
    for (const h of [hex(10 - d, 6 - d), hex(10 + d, 6 - d), hex(10, 6 + d)]) assert.ok(huntedSign({ hound: h, player: hex(10, 6) }).text.length <= 40);
  }
});

test('the mark is on the Hound when it is in view, and at the edge pointing the way when it is not', () => {
  const box = { left: 0, top: 60, right: 390, bottom: 520 };
  assert.deepEqual(houndMark({ x: 120, y: 200 }, box), { x: 120, y: 200, inside: true, angle: 0 });
  const below = houndMark({ x: 195, y: 700 }, box);
  assert.deepEqual([below.inside, below.x, below.y, below.angle], [false, 195, 492, 180], 'under the bottom stack: at the foot of the map, pointing down');
  const left = houndMark({ x: -300, y: 290 }, box);
  assert.deepEqual([left.inside, left.x, left.y, left.angle], [false, 28, 290, -90]);
  const corner = houndMark({ x: 900, y: -400 }, box);
  assert.ok(!corner.inside && corner.x <= 362 && corner.y >= 88 && corner.angle > 0 && corner.angle < 90);
});

test('the hint teaches what it is and the two ways out, and is not one of a turn\'s', () => {
  assert.equal(HINTS.hound.title, 'The Hound');
  assert.match(HINTS.hound.text, /^It hunts you and never gives up/);
  assert.match(HINTS.hound.text, /can’t follow you onto sanctuary ground: going home ends the hunt/);
  assert.match(HINTS.hound.text, /Or fight it: hard, but killing it wins a relic and sets the Wake back a little\.$/);
  assert.ok(!/!/.test(HINTS.hound.text));
  // It is told when the arrival has been put away (main.js), so it is never under it.
  assert.deepEqual(hintsFor([{ type: 'houndCame', at: hex(1, 1), distance: 4 }]), []);
});

test('its coming and its death are heard', () => {
  const came = worldSounds({ type: 'move' }, [{ type: 'houndCame' }], { terrain: 'grassland' });
  assert.deepEqual(came.filter((s) => s.name !== 'stepSoft').map((s) => [s.name, s.at]), [['dread', 0], ['hound', 700]], 'the low note at once, then the howl');
  const slain = worldSounds(null, [{ type: 'houndSlain' }], { inBattle: true });
  assert.deepEqual(slain.map((s) => s.name), ['houndDead'], 'a fight leaves it to the map');
  for (const n of ['dread', 'houndDead', 'hound']) assert.ok(SOUND_NAMES.includes(n), n);
});

test('houndOf: the Hound while it lives and hunts', () => {
  const { game, turns } = setup();
  assert.equal(houndOf(game), null, 'not yet come');
  game.expedition.wake = HOUND.at;
  turns.perform(game, { type: 'move', to: hex(11, 6) });
  const h = houndOf(game);
  assert.equal(h.type, 'hound');
  assert.equal(h.id, game.expedition.hound.id);
  const sign = huntedSign({ hound: h.position, player: game.player.position });
  assert.equal(sign.distance, hexDistance(h.position, game.player.position));
  game.expedition.hound.slain = true;
  assert.equal(houndOf(game), null, 'slain');
  game.expedition.hound.slain = false;
  game.expedition.status = 'ended';
  assert.equal(houndOf(game), null, 'the expedition is over');
});

test('?debug=hound: an expedition is put one step short of its coming, and stays a save a real game could make', () => {
  const { game, turns } = setup();
  assert.equal(primeHound(game), true);
  assert.equal(game.expedition.wake, houndThreshold(game) - 1);
  assert.ok(game.expedition.tally.peakWake >= game.expedition.wake);
  assert.deepEqual(game.expedition.wakestorm, { left: 0, struck: true }, 'its Wakestorm is past, as it is by then');
  assert.equal(primeHound(game), false, 'once');
  const real = createGame(createWorld('hound-debug', 40));
  assert.equal(primeHound(real), true);
  const back = restoreGame(JSON.parse(JSON.stringify(serializeGame(real))), { radius: 40 });
  assert.equal(back.ok, true, back.error);
  const r = turns.perform(game, { type: 'move', to: hex(11, 6) });
  const came = r.events.filter((e) => e.type === 'houndCame');
  assert.equal(came.length, 1, 'the next step off sanctuary ground brings it');
  assert.ok(!r.events.some((e) => e.type === 'wakestormWarned'), 'and the turn is the Hound\'s alone');
  assert.equal(primeHound(game), false, 'nothing to do once it has come');
});
