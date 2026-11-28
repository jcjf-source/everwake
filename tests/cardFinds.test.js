/**
 * G06: movement cards found on new ground and in places.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexNeighbors, hexDistance, DIRECTIONS, hexNeighbor } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { FIND_CHANCE, STARTING_DECK } from '../src/data/deckTuning.js';
import { validateLootTable } from '../src/data/items.js';
import { POI_TYPES, validatePoiType } from '../src/data/pois.js';
import { rollFind, rollShrineCard, FIND_TABLE_VERSION } from '../src/world/poiPlacement.js';
import { cardFindAt, cardForGround, rollCardFind, CARD_FIND_VERSION } from '../src/world/cardFinds.js';
import { inSanctuaryWard } from '../src/systems/enemies.js';
import { removeItem } from '../src/systems/inventory.js';
import { lastReport } from '../src/systems/expedition.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { reportRows } from '../src/ui/expeditionText.js';
import * as K from '../src/ui/clockText.js';
import * as P from '../src/ui/poiText.js';
import { giveStride } from './helpers/stride.js';
import { asciiGame } from './helpers/asciiMap.js';

const world = createWorld('everwake', 40);
const opts = { radius: 40, makeWorld: () => world };
const allHexes = () => {
  const out = [];
  for (let r = -40; r <= 40; r++) for (let q = -40; q <= 40; q++) if (world.has(hex(q, r))) out.push(hex(q, r));
  return out;
};

test('the same hex in the same world always gives the same result; another world differs', () => {
  const other = createWorld('mossy fen 12', 40);
  let differ = 0;
  for (const h of allHexes().slice(0, 800)) {
    assert.equal(cardFindAt(world, h), cardFindAt(world, h));
    if (other.has(h) && cardFindAt(other, h) !== cardFindAt(world, h)) differ++;
  }
  assert.ok(differ > 20, `${differ} hexes differ`);
  assert.equal(CARD_FIND_VERSION, 1);
});

test('about 12% of hexes hold a card, and the terrain decides which', () => {
  const hexes = allHexes().filter((h) => world.isWalkable(h));
  const found = hexes.map((h) => ({ h, card: cardFindAt(world, h) })).filter((x) => x.card);
  const share = found.length / hexes.length;
  assert.ok(Math.abs(share - FIND_CHANCE) < 0.02, `share ${share.toFixed(3)}`);
  const seen = new Set();
  for (const { h, card } of found) {
    const tile = world.tileAt(h);
    const near = DIRECTIONS.map((_, i) => hexNeighbor(h, i));
    seen.add(card);
    if (tile.terrain === 'shallowWater' || tile.river || near.some((n) => world.tileAt(n)?.river)) assert.equal(card, 'wade');
    else if (tile.terrain === 'hills' || tile.terrain === 'rocky') assert.equal(card, 'climb');
    else if ([h, ...near].some((n) => world.poiAt(n)?.type === 'ruins')) assert.equal(card, 'scout');
    else if (tile.terrain === 'grassland') assert.ok(card === 'walk' || card === 'secondWind', card);
    else assert.equal(card, 'walk');
  }
  for (const c of ['wade', 'climb', 'walk', 'secondWind']) assert.ok(seen.has(c), `some ${c}`);
});

test('the ground rules, case by case', () => {
  const none = Array(6).fill({ tile: { terrain: 'grassland' }, poi: null });
  assert.equal(cardForGround({ terrain: 'shallowWater' }, none), 'wade');
  assert.equal(cardForGround({ terrain: 'grassland' }, [{ tile: { terrain: 'shallowWater', river: true }, poi: null }, ...none.slice(1)]), 'wade');
  assert.equal(cardForGround({ terrain: 'hills' }, none), 'climb');
  assert.equal(cardForGround({ terrain: 'rocky' }, none), 'climb');
  assert.equal(cardForGround({ terrain: 'forest' }, [{ tile: { terrain: 'grassland' }, poi: { type: 'ruins' } }, ...none.slice(1)]), 'scout');
  assert.equal(cardForGround({ terrain: 'grassland' }, none, null, 3), 'secondWind');
  assert.equal(cardForGround({ terrain: 'grassland' }, none, null, 4), 'walk');
  assert.equal(cardForGround({ terrain: 'forest' }, none), 'walk');
  assert.equal(rollCardFind(1, hex(0, 0), { terrain: 'forest' }, none), rollCardFind(1, hex(0, 0), { terrain: 'forest' }, none));
});

/** A hex beyond the ward that holds a card, and a walkable neighbour to step from. */
function findSpot() {
  for (const h of allHexes()) {
    if (!world.isWalkable(h) || inSanctuaryWard(world, h) || !cardFindAt(world, h)) continue;
    const from = hexNeighbors(h).find((n) => world.isWalkable(n) && !world.enemySpawns.some((e) => hexDistance(e, n) <= 6 || hexDistance(e, h) <= 6));
    if (from) return { h, from };
  }
  return null;
}

test('a first walk finds the card: into the discard pile, logged and tallied; never again', () => {
  const game = giveStride(createGame(world));
  const turns = createTurnSystem();
  const { h, from } = findSpot();
  game.player.position = from;
  game.memory.observe(from, SIGHT_RADIUS);
  const card = cardFindAt(world, h);
  const hand = game.deck.hand();
  const discard = game.deck.discardCount();
  const r = turns.perform(game, { type: 'move', to: h });
  assert.ok(r.ok, r.reason);
  const e = r.events.find((x) => x.type === 'cardFound');
  assert.deepEqual(e, { type: 'cardFound', card, at: h, discard: discard + 1 });
  assert.deepEqual(game.deck.hand(), hand, 'not in the hand');
  assert.equal(game.deck.discardCount(), discard + 1);
  assert.ok(game.log.some((x) => x.type === 'cardFound'));
  assert.deepEqual(game.expedition.tally.foundCards, { [card]: 1 });
  assert.match(K.describeEvent(e), /^You find a .+ card · into your discard pile \(\d+\)$/);
  // Back and forth: nothing more.
  turns.perform(game, { type: 'move', to: from });
  const again = turns.perform(game, { type: 'move', to: h });
  assert.ok(again.ok);
  assert.equal(again.events.some((x) => x.type === 'cardFound'), false);
  assert.deepEqual(game.expedition.tally.foundCards, { [card]: 1 });
});

test('found cards are expedition loot: gone after a return, or a defeat; nothing on a later expedition', () => {
  const game = giveStride(createGame(world));
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const { h, from } = findSpot();
  game.player.position = from;
  game.memory.observe(from, SIGHT_RADIUS);
  turns.perform(game, { type: 'move', to: h });
  const card = cardFindAt(world, h);
  // Defeat by hunger, then set out again: the starting deck, and the hex is known ground.
  removeItem(game.player.inventory, 'rations', 2);
  game.player.health = 1;
  const r = turns.perform(game, { type: 'camp' });
  assert.equal(r.ended.outcome, 'defeated');
  assert.deepEqual(lastReport(game).foundCards, { [card]: 1 });
  assert.equal(reportRows(lastReport(game)).find((x) => x.key === 'cards').value.endsWith(card === 'secondWind' ? 'Second Wind' : card[0].toUpperCase() + card.slice(1)), true);
  setOut(game);
  assert.deepEqual(game.deck.cardCounts(), STARTING_DECK);
  giveStride(game);
  game.player.position = from;
  const later = createTurnSystem().perform(game, { type: 'move', to: h });
  assert.ok(later.ok);
  assert.equal(later.events.some((x) => x.type === 'cardFound'), false, 'walked before: no find');
  // A return clears them too.
  const g2 = giveStride(createGame(world));
  g2.player.position = from;
  g2.memory.observe(from, SIGHT_RADIUS);
  turns.perform(g2, { type: 'move', to: h });
  assert.equal(g2.deck.cardCount(), 13);
  g2.player.position = world.sanctuary;
  assert.ok(turns.perform(g2, { type: 'return' }).ok);
  setOut(g2);
  assert.deepEqual(g2.deck.cardCounts(), STARTING_DECK);
});

test('place loot can give movement cards: ruins, chests, shrines', () => {
  assert.equal(FIND_TABLE_VERSION, 2);
  for (const id of Object.keys(POI_TYPES)) assert.deepEqual(validatePoiType(POI_TYPES[id]), [], id);
  assert.ok(POI_TYPES.ruins.finds.some(([, e]) => e.card === 'scout'));
  assert.ok(POI_TYPES.chest.finds.some(([, e]) => e.card === 'secondWind'));
  assert.deepEqual(validateLootTable([[1, { card: 'weary' }]], 't'), ['t: unknown movement card weary']);
  assert.deepEqual(validateLootTable([[1, { card: 'scout', stone: 1 }]], 't'), []);

  // A chest whose roll is the card, on a hand-drawn map (ascii worlds have seed number 1).
  let q = 0;
  while (!rollFind(1, { q, r: 1, type: 'chest' }, 0).card) q++;
  assert.ok(q < 5000);
  const chestAt = hex(q, 1);
  const g = asciiGame([`S ${'. '.repeat(q + 1)}`, `. ${'. '.repeat(q + 1)}`]).game;
  g.world.setPoi(chestAt, 'chest');
  g.player.position = hex(q, 0);
  g.memory.observe(g.player.position, SIGHT_RADIUS);
  const before = g.deck.discardCount();
  const r = createTurnSystem().perform(g, { type: 'interact', at: chestAt });
  assert.ok(r.ok, r.reason);
  const ev = r.events[0];
  assert.equal(ev.card, 'secondWind');
  assert.equal('card' in ev.found, false, 'the card is not an item');
  assert.equal(g.deck.discardCount(), before + 1);
  assert.deepEqual(g.expedition.tally.foundCards, { secondWind: 1 });
  assert.match(P.describeInteracted(ev), /found (.+ and )?a Second Wind card/);

  // Shrines: a seeded chance of a Scout card.
  let hits = 0;
  for (let i = 0; i < 400; i++) if (rollShrineCard(9, { q: i, r: 0, type: 'shrine' }, 0) === 'scout') hits++;
  assert.ok(hits > 70 && hits < 130, `${hits} of 400`);
  assert.equal(rollShrineCard(9, { q: 0, r: 0, type: 'chest' }, 0), null);
});

test('saves keep the cards found; a version 3 save loads with none counted', () => {
  const game = giveStride(createGame(world));
  const { h, from } = findSpot();
  game.player.position = from;
  game.memory.observe(from, SIGHT_RADIUS);
  createTurnSystem().perform(game, { type: 'move', to: h });
  const data = JSON.parse(JSON.stringify(serializeGame(game)));
  const r = restoreGame(data, opts);
  assert.ok(r.ok, r.error);
  assert.deepEqual(r.game.expedition.tally.foundCards, game.expedition.tally.foundCards);
  assert.deepEqual(r.game.deck.serialize(), game.deck.serialize());
  const v3 = JSON.parse(JSON.stringify(data));
  v3.version = 3;
  delete v3.expedition.tally.foundCards;
  const old = restoreGame(v3, opts);
  assert.ok(old.ok, old.error);
  assert.deepEqual(old.game.expedition.tally.foundCards, {});
  const bad = JSON.parse(JSON.stringify(data));
  bad.expedition.tally.foundCards = { roadMarch: 1 };
  assert.match(restoreGame(bad, opts).error, /cards found/);
});
