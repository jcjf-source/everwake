import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexDistance } from '../src/world/hex.js';
import { createPlayer } from '../src/entities/player.js';
import { planRoute, checkStep } from '../src/systems/movement.js';
import { createTravel } from '../src/systems/travel.js';
import { createTurnSystem } from '../src/core/game.js';
import { decideTap } from '../src/ui/moveIntent.js';
import * as text from '../src/ui/travelText.js';
import { TERRAIN } from '../src/data/terrain.js';
import { asciiWorld, asciiGame } from './helpers/asciiMap.js';

const MAP = [
  'S . . f . G',
  '. M M M . .',
  '. . . . . W',
];

/** Manual scheduler: timers run only when the test says so. */
function fakeClock() {
  const queue = [];
  return {
    schedule: (fn, ms) => { const t = { fn, ms, live: true }; queue.push(t); return t; },
    cancel: (t) => { t.live = false; },
    pending: () => queue.filter((t) => t.live).length,
    tick() {
      const t = queue.find((x) => x.live);
      if (!t) return false;
      t.live = false;
      t.fn();
      return true;
    },
  };
}

function setup() {
  const { game, world, marks } = asciiGame(MAP);
  const { player } = game;
  const turns = createTurnSystem();
  const clock = fakeClock();
  const events = [];
  const positions = [];
  const travel = createTravel({
    step: (to) => { const r = turns.perform(game, { type: 'move', to }); if (r.ok) positions.push(player.position); return r; },
    onEvent: (e) => events.push(e),
    delay: 150,
    schedule: clock.schedule,
    cancel: clock.cancel,
  });
  return { game, world, marks, player, clock, events, positions, travel };
}

test('player starts at the given hex with full health and the starting kit', () => {
  const p = createPlayer(hex(3, -2));
  assert.deepEqual(p, {
    position: { q: 3, r: -2 }, background: null, health: 24, maxHealth: 24,
    inventory: { items: { rations: 2, healingPotion: 1 }, equipped: { weapon: 'huntingKnife', offhand: null, armor: 'paddedJerkin', charm: null } },
    pouch: [],
    relics: [],
    deck: { techniques: [], honed: [], cut: {} },
  });
});

test('checkStep: a walkable neighbour is allowed and nothing changes', () => {
  const { world, player, marks } = setup();
  assert.deepEqual(checkStep(player, world, hex(1, 0)), { ok: true });
  assert.deepEqual(player.position, marks.S, 'checking does not move');
});

test('checkStep: invalid steps are refused with a reason', () => {
  const { world, player } = setup();
  assert.deepEqual(checkStep(player, world, hex(2, 0)), { ok: false, reason: 'notAdjacent' }); // no teleport
  assert.deepEqual(checkStep(player, world, hex(0, 0)), { ok: false, reason: 'notAdjacent' }); // own hex
  assert.deepEqual(checkStep(player, world, hex(-1, 0)), { ok: false, reason: 'outside' });
  player.position = hex(1, 0);
  assert.deepEqual(checkStep(player, world, hex(1, 1)), { ok: false, reason: 'impassable' }); // mountain
});

test('planRoute statuses', () => {
  const { world, marks } = setup();
  assert.deepEqual(planRoute(world, marks.S, marks.S), { status: 'here' });
  assert.deepEqual(planRoute(world, marks.S, hex(9, 9)), { status: 'outside' });
  assert.deepEqual(planRoute(world, marks.S, hex(2, 1)), { status: 'impassable' });
  assert.deepEqual(planRoute(world, marks.S, hex(5, 2)), { status: 'impassable' }); // deep water
  const ok = planRoute(world, marks.S, marks.G);
  assert.equal(ok.status, 'ok');
  assert.equal(ok.path.length, 5, 'path excludes the start');
  assert.deepEqual(ok.path[ok.path.length - 1], marks.G);
  assert.equal(ok.cost, 1 + 1 + 2 + 1 + 1);

  const island = asciiWorld(['S . W . .', '. . W . .', '. . W . .']);
  assert.deepEqual(planRoute(island.world, island.marks.S, hex(4, 0)), { status: 'unreachable' });
});

test('travel: one hex per step, a pause between steps, arrives and leaves no timer', () => {
  const { game, world, marks, player, clock, events, positions, travel } = setup();
  const route = planRoute(world, marks.S, marks.G);
  travel.start(route.path);
  assert.equal(positions.length, 1, 'the first step is taken at once');
  assert.equal(travel.active, true);
  assert.deepEqual(travel.destination, marks.G);
  assert.equal(travel.remaining.length, 4);
  assert.equal(clock.pending(), 1);
  while (clock.tick()) { /* run each scheduled step */ }
  assert.deepEqual(player.position, marks.G);
  assert.equal(game.clock.turn, 5, 'one turn per hex entered');
  let prev = marks.S;
  for (const p of positions) { assert.equal(hexDistance(prev, p), 1, 'never teleports'); prev = p; }
  assert.deepEqual(events.map((e) => e.type), ['step', 'step', 'step', 'step', 'arrived']);
  assert.deepEqual(events.map((e) => e.done), [1, 2, 3, 4, 5]);
  assert.equal(travel.active, false);
  assert.equal(clock.pending(), 0, 'idle: nothing scheduled');
});

test('travel: the pause after a step can depend on the hex just entered', () => {
  const waits = [];
  const queue = [];
  const path = [hex(1, 0), hex(2, 0), hex(3, 0)];
  const travel = createTravel({
    step: () => ({ ok: true }),
    onEvent: () => {},
    delay: (at) => 100 * at.q,
    schedule: (fn, ms) => { waits.push(ms); queue.push(fn); return fn; },
    cancel: () => {},
  });
  travel.start(path);
  while (queue.length) queue.shift()();
  assert.deepEqual(waits, [100, 200], 'after the first and second hexes; nothing after arriving');
  assert.equal(travel.active, false);
});

test('steering replaces the pending route without taking a free step or resetting the pace', () => {
  const {world,marks,travel,clock,positions,events}=setup();
  const route=planRoute(world,marks.S,marks.G).path;
  assert.equal(travel.redirect(route),false);
  travel.start(route);
  assert.equal(travel.redirect([]),false);
  assert.deepEqual(travel.destination,marks.G);
  for (let i=0;i<10;i++) assert.ok(travel.redirect([route[1],route[0],marks.S]));
  assert.equal(clock.pending(),1);
  assert.equal(travel.walked,1);
  assert.deepEqual(positions,[route[0]]);
  assert.deepEqual(travel.destination,marks.S);
  clock.tick();
  assert.equal(travel.walked,2);
  clock.tick();
  clock.tick();
  assert.deepEqual(positions,[route[0],route[1],route[0],marks.S]);
  assert.equal(events.at(-1).type,'arrived');
  assert.equal(clock.pending(),0);
});

test('travel: stop interrupts between steps; restart retargets', () => {
  const { game, world, marks, player, clock, events, travel } = setup();
  travel.start(planRoute(world, marks.S, marks.G).path);
  clock.tick();
  assert.equal(travel.stop(), true);
  assert.equal(clock.pending(), 0);
  assert.equal(game.clock.turn, 2);
  assert.deepEqual(events.at(-1), { type: 'stopped', done: 2, total: 5, destination: marks.G });
  assert.equal(clock.tick(), false, 'no further steps after stopping');
  assert.equal(travel.stop(), false, 'stopping twice is harmless');

  // Retarget from where we stopped to a different destination.
  const elsewhere = hex(0, 2);
  travel.start(planRoute(world, player.position, elsewhere).path);
  while (clock.tick()) { /* */ }
  assert.deepEqual(player.position, elsewhere);

  // Starting a new route while travelling replaces the old one silently.
  travel.start(planRoute(world, player.position, marks.G).path);
  const n = events.length;
  travel.start(planRoute(world, player.position, hex(4, 2)).path);
  assert.equal(events.slice(n).some((e) => e.type === 'stopped'), false);
  while (clock.tick()) { /* */ }
  assert.deepEqual(player.position, hex(4, 2));
});

test('travel: a route that becomes blocked stops safely at the last good hex', () => {
  const { game, world, marks, player, clock, events, travel } = setup();
  const route = planRoute(world, marks.S, marks.G).path;
  travel.start(route);
  world.set(route[2], 'mountains'); // the third hex turns impassable mid-journey
  clock.tick(); // second step succeeds
  clock.tick(); // third step is refused
  assert.deepEqual(player.position, route[1]);
  assert.equal(travel.active, false);
  assert.equal(clock.pending(), 0);
  const e = events.at(-1);
  assert.deepEqual([e.type, e.reason, e.done, e.at], ['blocked', 'impassable', 2, route[2]]);
  assert.equal(game.clock.turn, 2, 'the failed step cost no turn');
});

test('decideTap: idle taps', () => {
  const { world, marks } = setup();
  const idle = { position: marks.S, preview: null, travelling: null };
  assert.deepEqual(decideTap(world, idle, null), { stop: false, action: { kind: 'clear' } });
  assert.deepEqual(decideTap(world, idle, marks.S).action, { kind: 'here' });
  assert.deepEqual(decideTap(world, idle, hex(1, 0)).action, { kind: 'step', to: hex(1, 0) });
  assert.deepEqual(decideTap(world, { ...idle, position: hex(1, 0) }, hex(1, 1)).action, { kind: 'impassable', at: hex(1, 1) });
  assert.deepEqual(decideTap(world, idle, hex(2, 1)).action, { kind: 'impassable', at: hex(2, 1) });

  const first = decideTap(world, idle, marks.G).action;
  assert.equal(first.kind, 'preview');
  assert.equal(first.preview.path.length, 5);
  const second = decideTap(world, { ...idle, preview: first.preview }, marks.G).action;
  assert.equal(second.kind, 'travel', 'tapping the previewed destination travels');
  const other = decideTap(world, { ...idle, preview: first.preview }, hex(4, 2)).action;
  assert.equal(other.kind, 'preview', 'tapping elsewhere retargets the preview');
  assert.deepEqual(other.preview.destination, hex(4, 2));

  const island = asciiWorld(['S . W . .', '. . W . .', '. . W . .']);
  const cut = decideTap(island.world, { position: island.marks.S, preview: null, travelling: null }, hex(4, 0));
  assert.deepEqual(cut.action, { kind: 'unreachable', at: hex(4, 0) });
});

test('decideTap: while travelling, a tap stops; other hexes then retarget', () => {
  const { world, marks } = setup();
  const moving = { position: hex(1, 0), preview: null, travelling: marks.G };
  assert.deepEqual(decideTap(world, moving, marks.G), { stop: true, action: null });
  assert.deepEqual(decideTap(world, moving, hex(1, 0)), { stop: true, action: null });
  assert.deepEqual(decideTap(world, moving, null), { stop: true, action: null });
  assert.deepEqual(decideTap(world, moving, hex(2, 0)), { stop: true, action: { kind: 'step', to: hex(2, 0) } });
  const far = decideTap(world, moving, hex(0, 2));
  assert.equal(far.stop, true);
  assert.equal(far.action.kind, 'preview', 'retarget needs a confirming tap like any route');
});

