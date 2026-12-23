/**
 * A few checks per text module, so a broken one is caught without pinning
 * every sentence the game says (wording changes freely while the game is
 * early). Behaviour that text depends on (what an event did, what a route
 * costs) is tested with the systems themselves.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { TERRAIN } from '../src/data/terrain.js';
import { describeEvent, describeClock, withEvents } from '../src/ui/clockText.js';
import { describeSelection } from '../src/ui/hud.js';
import * as travel from '../src/ui/travelText.js';
import * as combat from '../src/ui/combatText.js';
import * as items from '../src/ui/itemText.js';
import * as trip from '../src/ui/expeditionText.js';
import * as saves from '../src/ui/saveText.js';
import * as pois from '../src/ui/poiText.js';
import * as wake from '../src/ui/wakeText.js';

test('the turn log and the expedition line', () => {
  assert.equal(describeClock({ number: 3, status: 'active' }, 47), 'Expedition 3 · turn 47');
  assert.equal(describeClock({ number: 3, status: 'ended' }, 47), 'At the sanctuary · turn 47');
  assert.equal(describeEvent({ type: 'battleStarted', enemies: ['wolf', 'boar'] }), 'Battle with the wolf and the boar');
  assert.equal(describeEvent({ type: 'returned', number: 2 }), 'You return to the sanctuary · expedition 2 ends');
  assert.equal(withEvents('You wait a turn', []), 'You wait a turn');
  // Every event the game makes reads as something (an unknown type reads as its name).
  assert.equal(describeEvent({ type: 'somethingNew' }), 'somethingNew');
});

test('the selection readout and route previews', () => {
  assert.match(describeSelection(null), /inspect/i);
  // A player reads no coordinates unless the Menu’s "Hex coordinates" setting asks for them.
  assert.equal(describeSelection(hex(2, -3)), 'Hex');
  assert.equal(describeSelection(hex(2, -3), null, null, { coords: true }), 'Hex · q 2, r −3');
  assert.equal(describeSelection(hex(3, -2), TERRAIN.forest, hex(0, 0)), `Forest · move cost ${TERRAIN.forest.moveCost} · 3 hexes from sanctuary`);
  const forest = travel.placeLabel(hex(3, -2), TERRAIN.forest, hex(0, 0));
  assert.equal(forest, 'Forest');
  assert.equal(travel.placeLabel(hex(3, -2), TERRAIN.forest, hex(0, 0), { coords: true }), 'Forest · q 3, r −2');
  assert.equal(travel.placeLabel(hex(0, 0), TERRAIN.forest, hex(0, 0)), 'Sanctuary');
  assert.match(travel.describePreview(forest, 5, '+3 Wake (to 3)'), /^Route to Forest · 5 steps · \+3 Wake \(to 3\)/);
});

test('health, items and places', () => {
  assert.equal(combat.describeHealth(18, 24), 'Health 18/24');
  assert.equal(items.describeBundle({ healingPotion: 2, stone: 1 }), '1 stone, 2 healing potions');
  assert.equal(pois.poiName('ruins', 'Broken chapel'), 'Broken chapel (ruins)');
  assert.equal(pois.poiName('camp', 'Abandoned camp'), 'Abandoned camp', 'no repeated type');
});

test('the Wake bar and its events', () => {
  // The Wake is told in words, never as a number: its band, and whether it leans towards the next.
  assert.equal(wake.describeWake(32), 'Stirring');
  assert.equal(wake.describeWake(44), 'Stirring · growing restless');
  assert.equal(wake.describeWakeLabel(44), 'The Wake: Stirring, growing restless');
  assert.deepEqual([0, 7, 9, 17, 24, 25, 99, 100, 140].map(wake.wakeShown), [0, 0, 8, 17, 17, 25, 92, 100, 100], 'the bar moves in thirds of a band');
  assert.equal(wake.describeHome({ status: 'home' }), 'Home: you are here');
  assert.equal(wake.describeHome({ status: 'ok', wake: 6, health: 9 }), 'Home: some Wake · −9 health');
  assert.equal(wake.describeHome({ status: 'ok', wake: 9, wakeAfter: 52, health: 0 }), 'Home: a good deal of Wake · into Restless');
  assert.equal(wake.describeRouteWake({ wake: 2, wakeAfter: 5, health: 0 }), 'a little Wake');
  assert.equal(wake.describeRouteWake({ wake: 3, wakeAfter: 26, health: 0 }), 'some Wake · into Stirring');
  assert.equal(describeEvent({ type: 'wake', amount: 3, wake: 10, source: 'site' }), 'The land wakes a little (the site)');
  assert.equal(describeEvent({ type: 'wake', amount: -4, wake: 10, source: 'event' }), 'The land settles');
  // The exact count is still there for tuning (`?debug=wake`).
  wake.setWakeExact(true);
  assert.equal(wake.describeWake(32), 'Wake 32 · Stirring');
  assert.equal(wake.describeRouteWake({ wake: 2, wakeAfter: 5, health: 0 }), '+2 Wake (to 5)');
  wake.setWakeExact(false);
  assert.match(describeEvent({ type: 'wakeBand', band: 'breaking', name: 'Breaking', index: 4, wake: 100 }), /^The Wake breaks/);
});

test('the report and the save summary', () => {
  const report = {
    number: 1, turns: 30, steps: 12, farthest: 6, mapped: 40, places: 2, explored: 1, peakWake: 40,
    gathered: {}, found: {}, defeated: {}, battlesWon: 1, battlesFled: 0, deepest: 0,
    cardsFound: {}, cardsLeft: {}, crafted: {}, blueprints: [], cardsUsed: {},
    outcome: 'defeated', cause: 'wake', pack: { items: {}, equipped: {} },
  };
  assert.equal(trip.reportTitle(report), 'Expedition 1 · fallen');
  const rows = Object.fromEntries(trip.reportRows(report).map((r) => [r.key, r.value]));
  assert.equal(rows.wake, '40 · Stirring');
  assert.equal(rows.ended, 'fell to the Wake');
  assert.equal(saves.describeSummary({ seed: 'misty-tarn-417', expedition: 3, status: 'active', wake: 32 }), 'misty-tarn-417 · expedition 3 under way · Stirring');
});

test('the words of a rule keep to its numbers: Burn, the disciplines, the Bandolier', async () => {
  const { STATUS_TEXT } = await import('../src/ui/battleText.js');
  const { DISCIPLINE_TEXT } = await import('../src/ui/pouchText.js');
  const { MASTERY } = await import('../src/data/expeditionTuning.js');
  const { UPGRADES } = await import('../src/data/upgrades.js');
  // (systems/battle.js enemyPhase: a burn loses a third, not half.)
  assert.match(STATUS_TEXT.burn.about, /a third less each turn/);
  assert.deepEqual(MASTERY.disciplines.flurry, { firstQuick: 1 });
  assert.match(DISCIPLINE_TEXT.flurry, /first card each fight doesn’t count/);
  for (const [id, rules] of Object.entries(MASTERY.disciplines)) {
    if (id === 'flurry' || id === 'followUp') continue;
    assert.ok(DISCIPLINE_TEXT[id].includes(String(Object.values(rules)[0])), `${id}: ${DISCIPLINE_TEXT[id]}`);
  }
  assert.doesNotMatch(UPGRADES.bandolier.about, /\d/, 'the hand is not said in numbers that can go stale');
});
