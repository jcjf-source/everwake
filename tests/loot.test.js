/**
 * Card loot and blueprints (G12): card entries in find and enemy tables by
 * tier, finding a card (and leaving one behind with a full pouch), shrine
 * and deep-ruin blueprints (nothing when all are known), blueprints kept
 * through a defeat, the tally and report, the journal, and saves.
 */
import { findsOnly } from './helpers/findsOnly.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexDistance, hexNeighbors } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { POI_TYPES, POI_TYPE_IDS, validatePoiType } from '../src/data/pois.js';
import { ENEMY_TYPES, ENEMY_TYPE_IDS, validateEnemyType } from '../src/data/enemies.js';
import { BATTLE_CARDS, CHARGED_CARD_IDS } from '../src/data/battleCards.js';
import { BLUEPRINTS, WORLD } from '../src/data/expeditionTuning.js';
import { validateLootTable, lootKind } from '../src/data/items.js';
import { rollFindEntry, shrineLesson } from '../src/world/poiPlacement.js';
import { rollLootCard } from '../src/world/enemyPlacement.js';
import { tierOf, tierIndexOf, TIER_IDS } from '../src/world/tiers.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { addCard, pouchList, findCard, spareOffer } from '../src/systems/pouch.js';
import { learnableBlueprints, pickBlueprint, blueprintsProblem } from '../src/systems/blueprints.js';
import { finishExpedition, lastReport } from '../src/systems/expedition.js';
import { restoreGame, SAVE_VERSION, serializeGame } from '../src/systems/persistence.js';
import { restoreJournal } from '../src/systems/journal.js';
import { reportRows } from '../src/ui/expeditionText.js';
import { journalText, describeInteracted } from '../src/ui/poiText.js';
import { describeEvent } from '../src/ui/clockText.js';
import { swapView } from '../src/ui/eventText.js';
import { asciiGame } from './helpers/asciiMap.js';
import { winBattle } from './helpers/battle.js';

const RADIUS = WORLD.radius;
const SEED = 'everwake';
const world = createWorld(SEED, RADIUS);
const opts = { radius: RADIUS, makeWorld: (s, r) => (s === SEED && r === RADIUS ? world : createWorld(s, r)) };

const turnsFor = () => createTurnSystem({ reactions: createCombatReactions() });
function setup(w = world) {
  // These tests are about the find tables: sites keep them when no site event fits (helpers/findsOnly.js).
  return { game: findsOnly(createGame(w)), turns: turnsFor() };
}
/** Stand next to `poi` with it mapped and no enemy near. */
function besides(game, poi) {
  const h = hexNeighbors(poi).find((n) => game.world.isWalkable(n)) ?? poi;
  game.player.position = { q: h.q, r: h.r };
  game.memory.observe(poi, SIGHT_RADIUS);
  game.memory.observe(h, SIGHT_RADIUS);
  for (const e of game.enemies.list) if (hexDistance(e.position, h) <= 8) game.enemies.kill(e);
}
const interact = (turns, game, poi) => turns.perform(game, { type: 'interact', at: { q: poi.q, r: poi.r } });
const entryOf = (poi, use = 0) => rollFindEntry(world.seedNumber, poi, use, tierOf(world, poi));
const cardTier = (id) => BATTLE_CARDS[id].tier;

// ---------------------------------------------------------------- tables

test('card entries: tier 1 everywhere, tier 2 from the Mid Wilds, tier 3 only in the Deep Frontier; validation refuses higher', () => {
  for (const t of POI_TYPE_IDS) assert.deepEqual(validatePoiType(POI_TYPES[t]), [], t);
  for (const t of ENEMY_TYPE_IDS) assert.deepEqual(validateEnemyType(ENEMY_TYPES[t]), [], t);
  const seen = { inner: new Set(), mid: new Set(), deep: new Set() };
  for (const t of POI_TYPE_IDS) {
    for (const [i, tier] of TIER_IDS.entries()) {
      for (const [, e] of POI_TYPES[t].finds?.[tier] ?? []) {
        if (lootKind(e) !== 'card') continue;
        assert.ok(cardTier(e.card) <= i + 1, `${t} ${tier} holds ${e.card}`);
        seen[tier].add(cardTier(e.card));
      }
    }
  }
  assert.deepEqual([...seen.inner].sort(), [1]);
  assert.ok(seen.mid.has(2) && !seen.mid.has(3));
  assert.ok(seen.deep.has(3));
  assert.ok(POI_TYPES.ruins.finds.deep.some(([, e]) => e.blueprint === true), 'deep ruins hold a blueprint');
  for (const tier of ['inner', 'mid']) assert.ok(!POI_TYPES.ruins.finds[tier].some(([, e]) => e.blueprint), tier);
  assert.ok(ENEMY_TYPES.skeleton.loot.some(([, e]) => e.card), 'skeletons carry cards');
  // Validation.
  const bad = (table, o, re) => assert.ok(validateLootTable(table, 't', o).some((p) => re.test(p)), JSON.stringify(table));
  bad([[1, { card: 'fireFlask' }]], { maxCardTier: 2 }, /tier 3, above this table's tier 2/);
  bad([[1, { card: 'whirlwind' }]], undefined, /above this table's tier 1/);
  bad([[1, { card: 'slash' }]], { maxCardTier: 3 }, /unknown charged card slash/);
  bad([[1, { card: 'smokeBomb', wood: 1 }]], undefined, /holds only the card/);
  bad([[1, { blueprint: true }]], undefined, /only find tables/);
  bad([[1, { blueprint: 2 }]], { blueprints: true }, /must be \{ blueprint: true \}/);
  assert.deepEqual(validateLootTable([[1, { card: 'fireFlask' }], [1, { blueprint: true }]], 't', { maxCardTier: 3, blueprints: true }), []);
  assert.ok(validatePoiType({ ...POI_TYPES.cave, finds: { ...POI_TYPES.cave.finds, inner: [[1, { card: 'piercingThrust' }]] } }).length > 0);
});

test('card rolls are seeded and repeatable, and never above the place\'s tier', () => {
  let cards = 0;
  for (const poi of world.pois) {
    if (POI_TYPES[poi.type].effect !== 'finds') continue;
    for (let use = 0; use < poi.uses; use++) {
      const e = entryOf(poi, use);
      assert.deepEqual(e, entryOf(poi, use));
      if (lootKind(e) !== 'card') continue;
      cards += 1;
      assert.ok(cardTier(e.card) <= tierIndexOf(world, poi) + 1, `${e.card} at ${poi.q},${poi.r}`);
    }
  }
  assert.ok(cards > 0, 'this world holds card finds');
});

// ---------------------------------------------------------------- finding cards

const cardPoi = world.pois.find((p) => POI_TYPES[p.type].effect === 'finds' && lootKind(entryOf(p)) === 'card');

test('a card find goes into the pouch at full charges; the readout and tally say so', () => {
  assert.ok(cardPoi, 'a place whose first use is a card');
  const id = entryOf(cardPoi).card;
  const { game, turns } = setup();
  besides(game, cardPoi);
  const r = interact(turns, game, cardPoi);
  assert.equal(r.ok, true, r.reason);
  const [used, found] = r.events;
  assert.equal(used.type, 'interacted');
  assert.deepEqual([used.card, used.found], [id, {}]);
  assert.deepEqual(found, { type: 'cardFound', card: id, charges: BATTLE_CARDS[id].charges, at: { q: cardPoi.q, r: cardPoi.r }, poi: cardPoi.type, name: cardPoi.name });
  assert.deepEqual(pouchList(game), [{ id, charges: BATTLE_CARDS[id].charges }]);
  assert.deepEqual(game.expedition.tally.cardsFound, { [id]: 1 });
  assert.deepEqual(game.expedition.tally.cardsLeft, {});
  assert.match(describeEvent(found), new RegExp(`^You find an? ${BATTLE_CARDS[id].name} \\(\\d uses?\\) · into your pouch$`));
  assert.doesNotMatch(describeInteracted(used), /found/, 'the card is told by the next event');
});

test('a full pouch leaves the found card behind, and says so', () => {
  const id = entryOf(cardPoi).card;
  const { game, turns } = setup();
  for (const c of ['smokeBomb', 'smokeBomb', 'smokeBomb']) addCard(game, c);
  const before = pouchList(game);
  besides(game, cardPoi);
  const r = interact(turns, game, cardPoi);
  const found = r.events.find((e) => e.type === 'cardFound');
  assert.equal(found.left, true);
  assert.deepEqual(pouchList(game), before, 'the pouch is unchanged');
  assert.deepEqual(game.expedition.tally.cardsLeft, { [id]: 1 });
  assert.deepEqual(game.expedition.tally.cardsFound, {});
  assert.equal(describeEvent({ type: 'cardFound', card: 'fireFlask', charges: 1, left: true }), 'You find a Fire Flask · your pouch is full');
  // The same place in another game gives the same card: it is part of the world.
  const again = setup();
  besides(again.game, cardPoi);
  assert.equal(interact(again.turns, again.game, cardPoi).events[1].card, id);
});

/** A game that has just found the card of `cardPoi` with its pouch full of Smoke Bombs. */
function foundFull() {
  const s = setup();
  while (addCard(s.game, 'smokeBomb').ok);
  besides(s.game, cardPoi);
  interact(s.turns, s.game, cardPoi);
  return { ...s, id: entryOf(cardPoi).card };
}

test('a card found with the pouch full can take the place of one carried: not a turn, and it counts as found', () => {
  const { game, turns, id } = foundFull();
  const charges = BATTLE_CARDS[id].charges;
  assert.deepEqual(spareOffer(game), { id, charges });
  const size = pouchList(game).length;
  const turn = game.clock.turn;
  assert.equal(turns.perform(game, { type: 'swapCard', index: 1, card: id, out: 'whirlwind' }).reason, 'noCard', 'a stale button');
  assert.equal(turns.perform(game, { type: 'swapCard', index: size, card: id }).reason, 'noCard');
  assert.equal(turns.perform(game, { type: 'swapCard', index: 1, card: 'nothing' }).reason, 'noSpare');
  const r = turns.perform(game, { type: 'swapCard', index: 1, card: id, out: 'smokeBomb' });
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual(r.events[0], { type: 'cardSwapped', card: id, charges, out: 'smokeBomb', outCharges: BATTLE_CARDS.smokeBomb.charges });
  assert.match(describeEvent(r.events[0]), /^You swap Smoke Bomb · \d uses? for /);
  assert.deepEqual(pouchList(game)[1], { id, charges });
  assert.equal(pouchList(game).length, size);
  assert.equal(game.clock.turn, turn);
  assert.equal(spareOffer(game), null);
  assert.deepEqual(game.expedition.tally.cardsFound, { [id]: 1 });
  assert.deepEqual(game.expedition.tally.cardsLeft, {});
  assert.equal(turns.perform(game, { type: 'swapCard', index: 0 }).reason, 'noSpare', 'once only');
});

test('the found card can be left, and is walked away from by going on; dropping one makes room for it', () => {
  const a = foundFull();
  const before = pouchList(a.game);
  assert.deepEqual(a.turns.perform(a.game, { type: 'swapCard', index: null, card: a.id }).events[0].type, 'cardLeft');
  assert.deepEqual(pouchList(a.game), before);
  assert.deepEqual(a.game.expedition.tally.cardsLeft, { [a.id]: 1 });
  const b = foundFull();
  assert.equal(b.turns.perform(b.game, { type: 'wait' }).ok, true);
  assert.equal(b.game.player.spare, undefined);
  const c = foundFull();
  c.turns.perform(c.game, { type: 'dropCard', index: 0, card: 'smokeBomb' });
  assert.equal(pouchList(c.game).at(-1).id, c.id);
  assert.equal(c.game.player.spare, undefined);
});

test('a card waiting for room is saved with the game; one beside a pouch with room is refused', () => {
  const { game, id } = foundFull();
  const save = JSON.parse(JSON.stringify(serializeGame(game)));
  const back = restoreGame(save, { radius: game.world.radius, makeWorld: () => game.world });
  assert.equal(back.ok, true, back.error);
  assert.equal(spareOffer(back.game).id, id);
  save.player.pouch.pop();
  assert.equal(restoreGame(save, { radius: game.world.radius, makeWorld: () => game.world }).ok, false);
});

test('the swap is shown as a pick: the cards carried to leave, and the new one to leave instead', () => {
  const { game, id } = foundFull();
  const v = swapView(spareOffer(game), pouchList(game));
  assert.equal(v.choices.length, pouchList(game).length);
  assert.equal(v.found.card.id, id);
  assert.equal(v.skip.text, `Leave the ${BATTLE_CARDS[id].name}`);
});

test('an enemy carrying a card drops it into the pouch when it falls in battle', () => {
  const FIELD = Array.from({ length: 6 }, () => '. . . . . . . . . . . . . .');
  FIELD[2] = 'S . . . . . . . . . . . . .';
  const { game } = asciiGame(FIELD);
  const turns = turnsFor();
  let home = null;
  for (let q = 2; q < 13 && !home; q++) for (let r = 0; r < 6 && !home; r++) if (rollLootCard(1, { type: 'skeleton', home: hex(q, r) })) home = hex(q, r);
  assert.ok(home, 'a skeleton home with a card');
  const id = rollLootCard(1, { type: 'skeleton', home });
  const next = hexNeighbors(home).find((h) => game.world.isWalkable(h));
  game.player.position = next;
  game.memory.observe(next, SIGHT_RADIUS);
  const e = game.enemies.add('skeleton', home);
  e.mode = 'hunting';
  e.health = 1;
  turns.perform(game, { type: 'wait' });
  assert.ok(game.battle, 'the skeleton engages');
  const r = winBattle(turns, game);
  const found = r.events.find((x) => x.type === 'cardFound');
  assert.deepEqual([found.card, found.enemy, found.left], [id, 'skeleton', undefined]);
  assert.ok(r.events.findIndex((x) => x.type === 'enemyDefeated') < r.events.indexOf(found));
  assert.deepEqual(pouchList(game), [{ id, charges: BATTLE_CARDS[id].charges }]);
  assert.deepEqual(game.expedition.tally.cardsFound, { [id]: 1 });
});

test('findCard refuses what is not a charged card', () => {
  const { game } = setup();
  assert.throws(() => findCard(game, 'slash'));
});

// ---------------------------------------------------------------- blueprints

test('a new game knows the two starting blueprints; the learnable ones depend on the tier', () => {
  const { game } = setup();
  assert.deepEqual(game.progress.blueprints, ['herbalSurge', 'piercingThrust']);
  assert.deepEqual(BLUEPRINTS.start, ['herbalSurge', 'piercingThrust']);
  const upTo = (tier) => CHARGED_CARD_IDS.filter((id) => !BLUEPRINTS.start.includes(id) && BATTLE_CARDS[id].tier <= tier);
  assert.ok(learnableBlueprints(game, 0).includes('smokeBomb') && !learnableBlueprints(game, 0).includes('whirlwind'));
  for (const t of [0, 1, 2]) assert.deepEqual([...learnableBlueprints(game, t)].sort(), upTo(t + 1).sort());
  game.progress.blueprints = [...CHARGED_CARD_IDS];
  assert.equal(pickBlueprint(game, 2, 12345), null, 'nothing left to learn');
  assert.equal(blueprintsProblem(['smokeBomb', 'smokeBomb']), 'blueprint smokeBomb is listed twice');
  assert.equal(blueprintsProblem(['slash']), 'unknown blueprint slash');
  assert.equal(blueprintsProblem('x'), 'blueprints must be a list');
});

const shrines = world.pois.filter((p) => p.type === 'shrine');
const teaching = shrines.find((p) => shrineLesson(world.seedNumber, p).teaches);
const silent = shrines.find((p) => !shrineLesson(world.seedNumber, p).teaches);

test('reading a shrine may teach a blueprint (seeded per shrine), from its tier and below', () => {
  assert.ok(teaching && silent, 'shrines that teach and shrines that do not');
  const share = shrines.filter((p) => shrineLesson(world.seedNumber, p).teaches).length / shrines.length;
  assert.ok(share > 0.1 && share < 0.7, `about one in three teach (${share})`);
  const { game, turns } = setup();
  besides(game, teaching);
  const want = pickBlueprint(game, tierIndexOf(world, teaching), shrineLesson(world.seedNumber, teaching).pick);
  const r = interact(turns, game, teaching);
  assert.equal(r.ok, true, r.reason);
  const learned = r.events.find((e) => e.type === 'blueprintLearned');
  assert.deepEqual(learned, { type: 'blueprintLearned', blueprint: want, at: { q: teaching.q, r: teaching.r }, poi: 'shrine', name: teaching.name });
  assert.ok(BATTLE_CARDS[want].tier <= tierIndexOf(world, teaching) + 1);
  assert.deepEqual(game.progress.blueprints, ['herbalSurge', 'piercingThrust', want]);
  assert.deepEqual(game.expedition.tally.blueprints, [want]);
  assert.equal(describeEvent(learned), `You learn to make ${BATTLE_CARDS[want].plural}`);
  // The journal records it, and where.
  const entry = game.journal.entries.find((e) => e.type === 'blueprintLearned');
  assert.equal(entry.blueprint, want);
  assert.match(journalText(entry), new RegExp(`^Learned to make ${BATTLE_CARDS[want].plural} at ${teaching.name}`));
  assert.ok(restoreJournal(game.journal.serialize()).ok);
  // A shrine that does not teach teaches nothing.
  const b = setup();
  besides(b.game, silent);
  assert.ok(!interact(b.turns, b.game, silent).events.some((e) => e.type === 'blueprintLearned'));
  // With everything known, a teaching shrine has nothing to give.
  const c = setup();
  c.game.progress.blueprints = [...CHARGED_CARD_IDS];
  besides(c.game, teaching);
  const rc = interact(c.turns, c.game, teaching);
  assert.equal(rc.ok, true);
  assert.ok(!rc.events.some((e) => e.type === 'blueprintLearned'));
  assert.deepEqual(c.game.progress.blueprints, [...CHARGED_CARD_IDS]);
});

/** A copy of the world with one extra place: deep ruins at a deep hex whose first search is a blueprint. */
function deepRuinWorld() {
  for (let q = -RADIUS; q <= RADIUS; q++) {
    for (let r = -RADIUS; r <= RADIUS; r++) {
      const h = hex(q, r);
      if (!world.has(h) || !world.isWalkable(h) || world.poiAt(h) || tierOf(world, h) !== 'deep') continue;
      if (world.enemySpawns.some((e) => hexDistance(e, h) <= 8)) continue;
      const poi = Object.freeze({ q, r, type: 'ruins', name: 'Test ruins', uses: 1 });
      if (rollFindEntry(world.seedNumber, poi, 0, 'deep').blueprint !== true) continue;
      return { world: { ...world, poiAt: (x) => (x.q === q && x.r === r ? poi : world.poiAt(x)) }, poi };
    }
  }
  return null;
}

test('a Deep Frontier ruin can teach a blueprint; with nothing left to learn it gives nothing', () => {
  const made = deepRuinWorld();
  assert.ok(made, 'a deep hex whose ruin search is a blueprint');
  const { game, turns } = setup(made.world);
  besides(game, made.poi);
  const r = interact(turns, game, made.poi);
  assert.equal(r.ok, true, r.reason);
  const [used, learned] = r.events;
  assert.equal(learned.type, 'blueprintLearned');
  assert.equal(used.blueprint, learned.blueprint);
  assert.ok(CHARGED_CARD_IDS.includes(learned.blueprint) && !BLUEPRINTS.start.includes(learned.blueprint));
  assert.ok(game.progress.blueprints.includes(learned.blueprint));
  assert.doesNotMatch(describeInteracted(used), /nothing/);

  const b = setup(made.world);
  b.game.progress.blueprints = [...CHARGED_CARD_IDS];
  besides(b.game, made.poi);
  const rb = interact(b.turns, b.game, made.poi);
  assert.deepEqual(rb.events.map((e) => e.type).filter((t) => t !== 'discovered'), ['interacted', 'wake', 'insightEarned'], 'W06: opening a site raises the Wake; what it earned is told last');
  assert.equal(rb.events[0].blueprint, null);
  assert.match(describeInteracted(rb.events[0]), /: found nothing$/);
});

test('blueprints survive a defeat and a return; the report lists cards and blueprints', () => {
  const { game, turns } = setup();
  besides(game, teaching);
  interact(turns, game, teaching);
  const learned = game.progress.blueprints.at(-1);
  besides(game, cardPoi);
  interact(turns, game, cardPoi);
  finishExpedition(game, { type: 'defeated', at: game.player.position, enemy: 'wolf' });
  assert.deepEqual(game.player.pouch, [], 'the pouch is lost');
  assert.ok(game.progress.blueprints.includes(learned), 'the blueprint is kept');
  const report = lastReport(game);
  assert.deepEqual(report.blueprints, [learned]);
  assert.deepEqual(report.cardsFound, { [entryOf(cardPoi).card]: 1 });
  const rows = Object.fromEntries(reportRows(report).map((r) => [r.key, r.value]));
  assert.equal(rows.cards, BATTLE_CARDS[entryOf(cardPoi).card].name);
  assert.equal(rows.blueprints, BATTLE_CARDS[learned].name);
  assert.equal(setOut(game).ok, true);
  assert.ok(game.progress.blueprints.includes(learned));
  assert.deepEqual(game.expedition.tally.blueprints, [], 'the new expedition starts its own tally');
  // A return keeps them too.
  game.player.position = { ...world.sanctuary };
  game.clock.turn += 1;
  finishExpedition(game, { type: 'returned', number: game.expedition.number });
  assert.ok(game.progress.blueprints.includes(learned));
  const none = Object.fromEntries(reportRows(lastReport(game)).map((r) => [r.key, r.value]));
  assert.deepEqual([none.cards, none.blueprints], ['none', 'none']);
  const left = reportRows({ ...lastReport(game), cardsFound: { smokeBomb: 2 }, cardsLeft: { fireFlask: 1 } }).find((r) => r.key === 'cards');
  assert.equal(left.value, '2 Smoke Bombs · left behind: Fire Flask');
});

// ---------------------------------------------------------------- saves

test('saves keep blueprints and the card tally', () => {
  const { game, turns } = setup();
  besides(game, teaching);
  interact(turns, game, teaching);
  besides(game, cardPoi);
  interact(turns, game, cardPoi);
  const data = serializeGame(game, { savedAt: 'x' });
  assert.equal(data.version, SAVE_VERSION);
  const back = restoreGame(JSON.parse(JSON.stringify(data)), opts);
  assert.equal(back.ok, true, back.error);
  assert.deepEqual(back.game.progress.blueprints, game.progress.blueprints);
  assert.deepEqual(back.game.expedition.tally.cardsFound, game.expedition.tally.cardsFound);
  assert.deepEqual(back.game.expedition.tally.blueprints, game.expedition.tally.blueprints);
  assert.deepEqual(back.game.journal.entries, game.journal.entries);
});

test('a card still waiting for room when the expedition ends is left behind: what is saved at home always loads', async () => {
  const { finishExpedition } = await import('../src/systems/expedition.js');
  const { dropAtSanctuary } = await import('../src/systems/crafting.js');
  const load = (save, game) => restoreGame(JSON.parse(JSON.stringify(save)), { radius: game.world.radius, makeWorld: () => game.world });
  const { game, id } = foundFull();
  // (A hold's last beast can leave a card on the very turn that carries you home.)
  finishExpedition(game, { type: 'returned' });
  assert.equal(game.player.spare, undefined);
  assert.equal(dropAtSanctuary(game, 0, 'smokeBomb').ok, true);
  assert.equal(load(serializeGame(game), game).ok, true, 'room in the pouch again');
  // One brought home by an older version loads all the same, without it.
  const old = serializeGame(game);
  old.player.spare = [{ id, charges: 1 }];
  const back = load(old, game);
  assert.equal(back.ok, true, back.error);
  assert.equal(back.game.player.spare, undefined);
});
