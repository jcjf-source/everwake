/**
 * A whole Wildsong playthrough on the reference world. Unlike the
 * isolated tap checks, these walks have live beasts, weather, scenes,
 * the Wake and ordinary earned equipment. The bot knows the map, sees
 * all enemies and knows puzzle solutions. This checks progression and
 * persistence. It cannot tell us how quickly a player will learn them.
 *
 *   node tools/sim/wildsongs.mjs [new-directory-for-playtest-saves]
 *
 * To try a clearing in person, open the game in a private window and
 * import one of the optional JSON files. Listen to begin. When a
 * fight interrupts that first turn, a second file resumes after it.
 */
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createWorld } from '../../src/world/world.js';
import { hexDistance, hexEquals, hexesInRange, hexKey } from '../../src/world/hex.js';
import { createGame, createTurnSystem, setOut } from '../../src/core/game.js';
import { WORLD } from '../../src/data/expeditionTuning.js';
import { SONG_COUNTRIES, WILDSONGS } from '../../src/data/wildsongs.js';
import { createCombatReactions } from '../../src/systems/battleFlow.js';
import { planRoute } from '../../src/systems/movement.js';
import { parseSave } from '../../src/systems/persistence.js';
import { spareOffer } from '../../src/systems/pouch.js';
import { exportText } from '../../src/systems/saveSlot.js';
import { groundOf } from '../../src/systems/tools.js';
import { planningCost } from '../../src/systems/wake.js';
import { answered, checkSong, songRanks } from '../../src/systems/wildsongs.js';
import { nextWonderAction } from '../../tests/helpers/wonders.js';
import { prepare, battleChoice, sceneChoice, STRATEGIES } from './policy.mjs';

const directory = process.argv[2];
if (directory) mkdirSync(directory, { recursive: true });
const world = createWorld('everwake', WORLD.radius);
const turns = createTurnSystem({ reactions: createCombatReactions() });
let game = createGame(world);
let wins = 0;
let fights = 0;
let heardFirst = false;

function checkpoint(name) {
  const text = exportText(game);
  const load = parseSave(text, { radius: world.radius, makeWorld: () => world });
  assert.ok(load.ok, load.error);
  assert.equal(exportText(load.game, { now: () => load.savedAt }), text);
  game = load.game;
  if (directory && name) writeFileSync(join(directory, `${name}.json`), text, { flag: 'wx' });
}

function step(target) {
  // Keep a few hexes from roamers when possible. Replan after every
  // step since the beasts will have had their turns too.
  const danger = new Set();
  for (const e of game.enemies.list) {
    if (e.site || !e.health) continue;
    for (const p of hexesInRange(e.position, 3)) danger.add(hexKey(p));
  }
  const cost = planningCost(game);
  const route = planRoute(groundOf(game), game.player.position, target, {
    avoid: game.enemies.at,
    stepCost: (h) => cost(h) + (danger.has(hexKey(h)) ? 21 : 0) + (world.anomalyFieldAt(h) ? 200 : 0),
  });
  assert.ok(route.path?.length, `${route.status} going to ${hexKey(target)}`);
  return { type: 'move', to: route.path[0] };
}

function choice(w, home) {
  const here = game.player.position;
  const far = hexDistance(here, world.sanctuary);
  const near = hexDistance(here, w.at);
  const spare = spareOffer(game);
  if (spare) return { type: 'swapCard', index: null, card: spare.id };
  if (game.battle) return battleChoice(game);
  if (game.scene) return sceneChoice(game, { strategy: STRATEGIES.rusher });
  if (home && far < 2) return { type: 'return' };
  if (game.expedition.wonder || (!home && !near)) return nextWonderAction(w, game.expedition.wonder, here);
  const can = (country) => checkSong(game, { country }).ok;
  if (!home && far > 8 && can('ashlands')) return { type: 'sing', country: 'ashlands' };
  if (!home && far > 8 && can('barrowdowns')) return { type: 'sing', country: 'barrowdowns' };
  if (!home && near <= 12 && can('drownmoor')) return { type: 'sing', country: 'drownmoor' };
  if ((home || near < 20) && can('emberwood')) return { type: 'sing', country: 'emberwood' };
  return step(home ? world.sanctuary : w.at);
}

function journey(country, rank) {
  if (game.expedition.status !== 'active') {
    prepare(game);
    assert.ok(setOut(game).ok);
  }
  const distance = (w) => hexDistance(game.player.position, w.at);
  const w = world.wonders.filter((w) => w.country === country && !answered(game, w.id))
    .sort((a, b) => distance(a) - distance(b))[0];
  const start = game.clock.turn;
  const number = String(wins + 1).padStart(2, '0');
  let interrupted = false;
  let home = false;
  for (let i = 0; game.expedition.status === 'active'; i++) {
    assert.ok(i < 650, `stalled in ${country}`);
    const action = choice(w, home);
    if (action.act === 'listen') checkpoint(`${number}-${country}-${rank}`);
    if (interrupted && !game.battle && !game.scene && !spareOffer(game)) {
      assert.equal(game.expedition.wonder?.id, w.id);
      checkpoint(`${number}b-${country}-after-fight`);
      interrupted = false;
    }
    const wasBattle = !!game.battle;
    const r = turns.perform(game, action);
    assert.ok(r.ok, `${JSON.stringify(action)} refused (${r.reason})`);
    if (!wasBattle && game.battle) fights++;
    if (action.act === 'listen' && game.battle) interrupted = true;
    if (!heardFirst && r.events.some((e) => e.type === 'songHeard')) {
      checkpoint('00-first-call');
      heardFirst = true;
    }
    const win = r.events.find((e) => e.type === 'wonderAnswered' && hexEquals(w.at, e.at));
    if (win) {
      assert.equal(win.rank, rank);
      assert.equal(win.choir, wins + 1 === SONG_COUNTRIES.length);
      wins++;
      home = true;
    }
    if (game.expedition.wonder || win || action.type === 'sing' || game.clock.turn % 11 === 0 || r.ended) checkpoint();
  }
  const result = game.progress.history.at(-1).outcome;
  console.log(`${game.expedition.number}  ${WILDSONGS[country].song} ${rank}  ${game.clock.turn - start} turns  ${result}`);
  assert.equal(songRanks(game)[country], rank);
}

for (const rank of [1, 2]) for (const country of SONG_COUNTRIES) journey(country, rank);
assert.equal(wins, 2 * SONG_COUNTRIES.length);
checkpoint('13-home');
console.log(`${wins} wonders answered, ${fights} fights, ${game.clock.turn} turns`);
