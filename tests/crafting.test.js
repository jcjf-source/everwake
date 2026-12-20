/**
 * Sanctuary crafting (G13): crafting each draft card from exact materials,
 * each refusal, materials leaving the pack, the card at full charges, no
 * crafting during an expedition, dropping at the sanctuary, the next
 * expedition's report, saves, and the Prepare list's text.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/world/world.js';
import { BATTLE_CARDS, CHARGED_CARD_IDS } from '../src/data/battleCards.js';
import { createGame, setOut } from '../src/core/game.js';
import { finishExpedition, lastReport } from '../src/systems/expedition.js';
import { addItem, countOf } from '../src/systems/inventory.js';
import { addCard, pouchList } from '../src/systems/pouch.js';
import { POUCH } from '../src/data/expeditionTuning.js';
import { checkCraft, craft, craftView, craftCost, dropAtSanctuary } from '../src/systems/crafting.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import { reportRows } from '../src/ui/expeditionText.js';
import * as CT from '../src/ui/craftText.js';
import { describeEvent } from '../src/ui/clockText.js';

const RADIUS = 40;
const SEED = 'everwake';
const world = createWorld(SEED, RADIUS);
const opts = { radius: RADIUS, makeWorld: (s, r) => (s === SEED && r === RADIUS ? world : createWorld(s, r)) };

/** A game whose first expedition has just ended (`outcome`), at the sanctuary, with an empty pack. */
function atSanctuary({ outcome = 'returned', known = CHARGED_CARD_IDS } = {}) {
  const game = createGame(world);
  game.progress.blueprints = [...known];
  game.clock.turn += 1;
  game.player.position = { ...world.sanctuary };
  if (outcome === 'returned') finishExpedition(game, { type: 'returned', number: 1 });
  else finishExpedition(game, { type: 'defeated', at: game.player.position, enemy: 'wolf' });
  game.player.inventory.items = {};
  return game;
}
const give = (game, bundle) => { for (const [m, n] of Object.entries(bundle)) addItem(game.player.inventory, m, n); };

test('every draft card can be crafted from exactly its cost: materials leave the pack, the card arrives at full charges', () => {
  for (const id of CHARGED_CARD_IDS) {
    const game = atSanctuary();
    const cost = BATTLE_CARDS[id].craft;
    give(game, cost);
    give(game, { rations: 2 }); // something else in the pack stays
    assert.deepEqual(checkCraft(game, id), { ok: true, cost: { ...cost } }, id);
    const r = craft(game, id);
    assert.equal(r.ok, true, id);
    assert.deepEqual(r.event, { type: 'crafted', card: id, charges: BATTLE_CARDS[id].charges, cost: { ...cost } });
    for (const m of Object.keys(cost)) assert.equal(countOf(game.player.inventory, m), 0, `${id}: ${m} used up`);
    assert.equal(countOf(game.player.inventory, 'rations'), 2);
    assert.deepEqual(pouchList(game), [{ id, charges: BATTLE_CARDS[id].charges }]);
    assert.deepEqual(game.progress.prepared, { [id]: 1 });
    assert.equal(checkCraft(game, id).reason, 'noMaterials', `${id}: one cost makes one card`);
  }
});

test('refusals: notKnown, noMaterials with what is missing, pouchFull, onExpedition; a refusal changes nothing', () => {
  let game = atSanctuary({ known: ['herbalSurge', 'piercingThrust'] });
  give(game, { wood: 5, stone: 5, herbs: 5 });
  const before = JSON.stringify({ inv: game.player.inventory, pouch: game.player.pouch, progress: game.progress });
  assert.deepEqual(checkCraft(game, 'fireFlask'), { ok: false, reason: 'notKnown' });
  assert.deepEqual(craft(game, 'fireFlask'), { ok: false, reason: 'notKnown' });
  assert.equal(checkCraft(game, 'slash').reason, 'notKnown', 'a gear card has no recipe');
  assert.equal(checkCraft(game, 'nonsense').reason, 'notKnown');
  assert.equal(JSON.stringify({ inv: game.player.inventory, pouch: game.player.pouch, progress: game.progress }), before);

  game = atSanctuary();
  give(game, { wood: 1, herbs: 1 });
  assert.deepEqual(checkCraft(game, 'fireFlask'), { ok: false, reason: 'noMaterials', missing: { wood: 1, stone: 1, herbs: 1 } });
  assert.deepEqual(checkCraft(game, 'smokeBomb'), { ok: false, reason: 'noMaterials', missing: { herbs: 1 } });
  assert.deepEqual(craftCost(game, 'fireFlask'), [{ item: 'wood', need: 2, have: 1 }, { item: 'stone', need: 1, have: 0 }, { item: 'herbs', need: 2, have: 1 }]);

  game = atSanctuary();
  give(game, BATTLE_CARDS.herbalSurge.craft);
  for (let i = 0; i < POUCH.capacity; i++) addCard(game, 'smokeBomb');
  assert.deepEqual(checkCraft(game, 'herbalSurge'), { ok: false, reason: 'pouchFull' });
  assert.equal(countOf(game.player.inventory, 'herbs'), BATTLE_CARDS.herbalSurge.craft.herbs);
  // Drop one at the sanctuary to make room.
  const d = dropAtSanctuary(game, 0, 'smokeBomb');
  assert.deepEqual(d, { ok: true, event: { type: 'cardDropped', card: 'smokeBomb', charges: 1, index: 0 } });
  assert.equal(dropAtSanctuary(game, 0, 'fireFlask').reason, 'noCard', 'a stale button is refused');
  assert.equal(craft(game, 'herbalSurge').ok, true);

  // During an expedition: no crafting, no dropping here.
  game = createGame(world);
  give(game, { herbs: 3 });
  assert.deepEqual(checkCraft(game, 'herbalSurge'), { ok: false, reason: 'onExpedition' });
  assert.equal(craft(game, 'herbalSurge').ok, false);
  assert.equal(countOf(game.player.inventory, 'herbs'), 3 + 0);
  addCard(game, 'smokeBomb');
  assert.equal(dropAtSanctuary(game, 0).reason, 'onExpedition');
});

test('the Prepare list: known blueprints in card order with costs held, and the Craft button\'s state', () => {
  const game = atSanctuary({ known: ['piercingThrust', 'herbalSurge', 'smokeBomb'] });
  give(game, { herbs: 2, wood: 1 });
  const view = craftView(game);
  assert.deepEqual(view.map((c) => c.id), ['herbalSurge', 'smokeBomb', 'piercingThrust']);
  const rows = view.map(CT.craftRow);
  assert.deepEqual(rows[0], {
    name: 'Herbal Surge · 2 uses', about: BATTLE_CARDS.herbalSurge.about, cost: '2 / 4 herbs', chips: [{ item: 'herbs', text: '4 herbs · 2 short', tone: 'loss' }], note: 'need 2 herbs', button: 'Craft',
    label: 'Craft Herbal Surge (2 uses) from 4 herbs: need 2 herbs',
  });
  assert.deepEqual([rows[1].name, rows[1].cost, rows[1].note, view[1].check.ok], ['Smoke Bomb · 1 use', '1 / 1 wood · 2 / 2 herbs', '', true]);
  assert.equal(rows[1].label, 'Craft Smoke Bomb (1 use) from 1 wood and 2 herbs');
  assert.equal(rows[2].cost, '1 / 3 wood · 0 / 3 stone');
  for (let i = 0; i < POUCH.capacity; i++) addCard(game, 'whirlwind');
  assert.equal(CT.craftRow(craftView(game)[1]).note, 'pouch full');
  // Text for outcomes and refusals.
  assert.equal(describeEvent({ type: 'crafted', card: 'smokeBomb', charges: 1, cost: { wood: 1, herbs: 2 } }), 'You craft a Smoke Bomb (1 use) from 1 wood and 2 herbs · it is in your pouch');
  assert.equal(CT.describeCraftRefused({ reason: 'noMaterials', missing: { wood: 1, stone: 2 } }), 'Not enough in your pack: you need 1 wood and 2 stone more');
  assert.equal(CT.describeCraftRefused({ reason: 'pouchFull' }), 'Your pouch is full: drop a card to make room');
  assert.equal(CT.describeCraftRefused({ reason: 'notKnown' }), 'You do not know how to make that yet');
  assert.equal(CT.describeCraftRefused({ reason: 'onExpedition' }), 'Cards are crafted at the sanctuary, between expeditions');
  assert.equal(CT.describeMaterials({ wood: 2, stone: 1, herbs: 2 }), '2 wood, 1 stone and 2 herbs');
});

test('crafted cards set out in the pouch, and the next expedition\'s report lists them', () => {
  const game = atSanctuary();
  give(game, { herbs: 4, wood: 1 });
  assert.equal(craft(game, 'smokeBomb').ok, true);
  assert.equal(craft(game, 'herbalSurge').ok, false, 'not enough herbs left for both');
  const r = setOut(game);
  assert.equal(r.ok, true);
  assert.deepEqual(pouchList(game), [{ id: 'smokeBomb', charges: 1 }]);
  assert.deepEqual(game.expedition.tally.crafted, { smokeBomb: 1 });
  assert.deepEqual(game.progress.prepared, {});
  assert.equal(checkCraft(game, 'smokeBomb').reason, 'onExpedition');
  game.clock.turn += 1;
  game.player.position = { ...world.sanctuary };
  finishExpedition(game, { type: 'returned', number: 2 });
  const rows = Object.fromEntries(reportRows(lastReport(game)).map((x) => [x.key, x.value]));
  assert.equal(rows.crafted, 'Smoke Bomb');
  assert.deepEqual(pouchList(game), [{ id: 'smokeBomb', charges: 1 }], 'a return keeps it');
  // Crafting after a defeat (with materials found again somehow) keeps the card through setting out.
  const lost = atSanctuary({ outcome: 'defeated' });
  give(lost, BATTLE_CARDS.herbalSurge.craft);
  assert.equal(craft(lost, 'herbalSurge').ok, true);
  setOut(lost);
  assert.deepEqual(pouchList(lost), [{ id: 'herbalSurge', charges: 2 }]);
});

test('saves keep the cards crafted at the sanctuary', () => {
  const game = atSanctuary({ outcome: 'defeated' });
  give(game, BATTLE_CARDS.herbalSurge.craft);
  craft(game, 'herbalSurge');
  const data = JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' })));
  const back = restoreGame(data, opts);
  assert.equal(back.ok, true, back.error);
  assert.deepEqual(back.game.progress.prepared, { herbalSurge: 1 });
  assert.deepEqual(pouchList(back.game), [{ id: 'herbalSurge', charges: 2 }], 'a crafted card after a defeat is allowed');});

test('Ember Tooth: a Thunderstone crafted has one more use, and is made up to that at home', async () => {
  const { gainRelic } = await import('../src/systems/relics.js');
  const { refillPouch, fullChargesOf } = await import('../src/systems/pouch.js');
  const game = atSanctuary();
  gainRelic(game, 'emberTooth');
  const base = BATTLE_CARDS.thunderstone.charges;
  assert.equal(fullChargesOf(game, 'thunderstone'), base + 1);
  give(game, BATTLE_CARDS.thunderstone.craft);
  assert.equal(craftView(game).find((c) => c.id === 'thunderstone').charges, base + 1, 'the Prepare list says so');
  const r = craft(game, 'thunderstone');
  assert.equal(r.ok, true);
  assert.equal(r.event.charges, base + 1);
  assert.deepEqual(pouchList(game), [{ id: 'thunderstone', charges: base + 1 }]);
  // A charge spent on the road is made up at home: to the tooth's count, not the card's own.
  game.player.pouch[0].charges = 1;
  refillPouch(game);
  assert.deepEqual(pouchList(game), [{ id: 'thunderstone', charges: base + 1 }]);
  // The tooth put away: a card's full charges are its own again, and one made up past that keeps them.
  game.player.relics[0].slotted = false;
  assert.equal(fullChargesOf(game, 'thunderstone'), base);
  refillPouch(game);
  assert.deepEqual(pouchList(game), [{ id: 'thunderstone', charges: base + 1 }]);
});
