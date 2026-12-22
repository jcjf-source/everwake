import assert from 'node:assert/strict';
import test from 'node:test';
import { createReachWorld } from '../src/world/reach.js';
import { approaches, command, course, hike, launch, voyageOrders } from '../src/systems/voyage.js';
import { hexDistance } from '../src/world/hex.js';
import { plan } from '../tools/sim/naval.mjs';

const w = createReachWorld('playtest');
function act(s, ...ids) {
  for (const id of ids) assert.ok(command(w, s, id), id + ' at ' + s.phase);
}

test('routes use navigable water between every pair of moorings and reach all sites on foot', () => {
  for (const world of [w, createReachWorld('gales'), createReachWorld('everwake')]) {
    for (const a of world.islands) {
      for (const b of world.islands) if (a !== b) {
        const path = course(world, a.id, b.id);
        assert.deepEqual(path[0], a.landing.water);
        assert.deepEqual(path.at(-1), b.landing.water);
        assert.ok(path.every((h, i) => world.isSailable(h) && (!i || hexDistance(h, path[i-1]) === 1)));
      }
      if (a.id !== 'harbour') {
        const path = hike(world, { port: a.id, foot: a.landing.land });
        assert.ok(path.length > 1 && path.every(h => world.tileAt(h).island === a.id));
      }
    }
  }
});

test('skiff to shore, salvage, return, bank cargo and replay without leaking trip state', () => {
  const s = launch();
  assert.equal(command(w, s, 'guns'), null);
  act(s, 'barb', 'gulls', 'direct', 'wreck');
  assert.equal(s.cargo, 2);
  s.battle.hp = 1;
  act(s, 'guns', 'land', 'walk', 'take', 'walk');
  assert.ok(!voyageOrders(w, s).some(o => o.id === 'gulls'));
  act(s, 'harbour');
  if (s.battle) {
    s.battle.hp = 1;
    if (s.battle.enemy < 3) act(s, 'turn');
    act(s, 'spear');
  }
  assert.equal(s.phase, 'report');
  assert.ok(s.bank >= 8);
  act(s, 'again');
  assert.deepEqual(s, { ...launch(), bank: s.bank, trip: 2 });
});

test('flanking takes a real detour and silences the first salvo only', () => {
  const s = launch();
  act(s,'oak','crown');
  const { direct, flank } = approaches(w,s);
  assert.notDeepEqual(flank,direct);
  assert.ok(flank.every((h,i) => w.isSailable(h) && (!i || hexDistance(h,flank[i-1]) === 1)));
  act(s,'flank');
  assert.ok(s.wake > 0);
  assert.deepEqual(s.track,flank);
  act(s,'quiet');
  assert.deepEqual(s.battle.targets,[]);
  act(s,'end');
  assert.ok(s.battle.targets.length);
});

test('a close Wake draws pursuit, ditching cargo forfeits the crown, surviving with it wins', () => {
  const s = launch();
  act(s, 'oak', 'crown', 'direct', 'quiet');
  s.battle.hp = 1;
  act(s, 'guns', 'land', 'walk', 'take', 'walk');
  s.wake = 98;
  act(s, 'harbour', 'guns');
  const copy = structuredClone(s);
  act(s, 'cut');
  assert.equal(s.victories, 0);
  assert.equal(s.bank, 0);
  act(copy, 'dive');
  assert.equal(copy.victories, 1);
  assert.equal(copy.bank, 9);
});

test('a complete crown voyage is winnable through normal commands and replayable', () => {
  const world = createReachWorld('crown run');
  const s = launch(), log = [];
  function play(id) {
    assert.ok(command(world,s,id), id);
    log.push(id);
  }
  function fight() {
    while (s.battle && !s.battle.breach && s.battle.round < 22) {
      for (const id of plan(s,'mixed')) {
        play(id);
        if (!s.battle || s.battle.breach) break;
      }
    }
  }
  ['oak','crown','direct','quiet'].forEach(play);
  fight();
  assert.equal(s.phase,'shore');
  ['land','walk','take','walk','harbour'].forEach(play);
  fight();
  assert.equal(s.victories,1);
  const replay = launch();
  for (const id of log) command(world,replay,id);
  assert.deepEqual(replay,s);
});
