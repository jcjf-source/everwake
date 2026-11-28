/**
 * Card loot and blueprints (G12): card entries in find and enemy tables by
 * tier, finding a card (and leaving one behind with a full pouch), shrine
 * and deep-ruin blueprints (nothing when all are known), blueprints kept
 * through a defeat, the tally and report, the journal, and saves.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexDistance, hexNeighbors } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { POI_TYPES, POI_TYPE_IDS, validatePoiType } from '../src/data/pois.js';
import { ENEMY_TYPES, ENEMY_TYPE_IDS, validateEnemyType } from '../src/data/enemies.js';
import { BATTLE_CARDS, CHARGED_CARD_IDS } from '../src/data/battleCards.js';
import { BLUEPRINTS } from '../src/data/expeditionTuning.js';
import { validateLootTable, lootKind } from '../src/data/items.js';
import { rollFindEntry, shrineLesson } from '../src/world/poiPlacement.js';
import { rollLootCard } from '../src/world/enemyPlacement.js';
import { tierOf, tierIndexOf, TIER_IDS } from '../src/world/tiers.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { addCard, pouchList, findCard } from '../src/systems/pouch.js';
import { learnableBlueprints, pickBlueprint, blueprintsProblem } from '../src/systems/blueprints.js';
import { finishExpedition, lastReport } from '../src/systems/expedition.js';
import { restoreGame, SAVE_VERSION } from '../src/systems/persistence.js';
import { restoreJournal } from '../src/systems/journal.js';
import { reportRows } from '../src/ui/expeditionText.js';
import { journalText, describeInteracted } from '../src/ui/poiText.js';
import { describeEvent } from '../src/ui/clockText.js';
import { asciiGame } from './helpers/asciiMap.js';
import { giveStamina, saveGame } from './helpers/stamina.js';
import { winBattle } from './helpers/battle.js';

const RADIUS = 40;
const SEED = 'everwake';
const world = createWorld(SEED, RADIUS);
const opts = { radius: RADIUS, makeWorld: (s, r) => (s === SEED && r === RADIUS ? world : createWorld(s, r)) };

const turnsFor = () => createTurnSystem({ reactions: createCombatReactions() });
function setup(w = world) {
  return { game: giveStamina(createGame(w)), turns: turnsFor() };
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
  assert.equal(describeEvent({ type: 'cardFound', card: 'fireFlask', charges: 1, left: true }), 'You find a Fire Flask · your pouch is full, so you leave it');
  // The same place in another game gives the same card: it is part of the world.
  const again = setup();
  besides(again.game, cardPoi);
  assert.equal(interact(again.turns, again.game, cardPoi).events[1].card, id);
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
  assert.deepEqual(learnableBlueprints(game, 0), ['smokeBomb']);
  assert.deepEqual(learnableBlueprints(game, 1), ['smokeBomb', 'whirlwind']);
  assert.deepEqual(learnableBlueprints(game, 2), ['smokeBomb', 'whirlwind', 'fireFlask']);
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
  assert.ok(['smokeBomb', 'whirlwind', 'fireFlask'].includes(learned.blueprint));
  assert.ok(game.progress.blueprints.includes(learned.blueprint));
  assert.doesNotMatch(describeInteracted(used), /nothing/);

  const b = setup(made.world);
  b.game.progress.blueprints = [...CHARGED_CARD_IDS];
  besides(b.game, made.poi);
  const rb = interact(b.turns, b.game, made.poi);
  assert.deepEqual(rb.events.map((e) => e.type).filter((t) => t !== 'discovered'), ['interacted']);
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

test('saves keep blueprints and the card tally; older saves get the defaults; bad lists are refused', () => {
  const { game, turns } = setup();
  besides(game, teaching);
  interact(turns, game, teaching);
  besides(game, cardPoi);
  interact(turns, game, cardPoi);
  const data = saveGame(game, { savedAt: 'x' });
  assert.equal(data.version, SAVE_VERSION);
  const back = restoreGame(JSON.parse(JSON.stringify(data)), opts);
  assert.equal(back.ok, true, back.error);
  assert.deepEqual(back.game.progress.blueprints, game.progress.blueprints);
  assert.deepEqual(back.game.expedition.tally.cardsFound, game.expedition.tally.cardsFound);
  assert.deepEqual(back.game.expedition.tally.blueprints, game.expedition.tally.blueprints);
  assert.deepEqual(back.game.journal.entries, game.journal.entries);

  const rejects = (mutate, re) => {
    const d = JSON.parse(JSON.stringify(data));
    mutate(d);
    const r = restoreGame(d, opts);
    assert.equal(r.ok, false, String(re));
    assert.match(r.error, re);
  };
  rejects((d) => { d.progress.blueprints.push('herbalSurge'); }, /listed twice/);
  rejects((d) => { d.progress.blueprints.push('slash'); }, /unknown blueprint slash/);
  rejects((d) => { delete d.progress.blueprints; }, /blueprints must be a list/);
  rejects((d) => { d.expedition.tally.cardsFound = { brace: 1 }; }, /cardsFound names unknown brace/);
  rejects((d) => { d.expedition.tally.cardsLeft = { fireFlask: 0 }; }, /cardsLeft fireFlask/);
  rejects((d) => { delete d.expedition.tally.blueprints; }, /blueprints must be a list/);

  // A format 8 save (before G12) knows the starting blueprints, with an empty card tally.
  const old = JSON.parse(JSON.stringify(saveGame(setup().game, { savedAt: 'x' })));
  old.version = 8;
  delete old.progress.blueprints;
  delete old.progress.prepared;
  for (const k of ['cardsFound', 'cardsLeft', 'crafted', 'blueprints']) delete old.expedition.tally[k];
  const o = restoreGame(old, opts);
  assert.equal(o.ok, true, o.error);
  assert.deepEqual(o.game.progress.blueprints, ['herbalSurge', 'piercingThrust']);
  assert.deepEqual(o.game.progress.prepared, {});
  assert.deepEqual(o.game.expedition.tally.cardsFound, {});
  assert.deepEqual(o.game.expedition.tally.blueprints, []);
});
