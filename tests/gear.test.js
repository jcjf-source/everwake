/**
 * Gear built from parts: a base item and affixes, held as one item id, and
 * the passive effects gear has in a fight.
 */
import { test } from 'node:test';
import { PLAYER_BASE } from '../src/entities/player.js';
import assert from 'node:assert/strict';
import { createWorld } from '../src/world/world.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { ITEMS, ITEM_IDS, SLOTS, itemDef, slotOf, gearKey, gearProblem, gearRarity, baseOf, sortItems, validateItem, validateLootTable } from '../src/data/items.js';
import { GEAR_AFFIXES, GEAR_AFFIX_IDS, GEAR_RULES, MAX_AFFIXES, gearAffixDef, validateAffix, gearRulesProblems } from '../src/data/gearAffixes.js';
import { BATTLE_RULE_DEFAULTS } from '../src/data/relics.js';
import { addsNothing, rollGear } from '../src/data/gearLoot.js';
import { addItem, countOf, equip, unequip, equippedIn, equipmentBonus, gearRule, gearRules, createInventory } from '../src/systems/inventory.js';
import { inventoryView, fillDebugGear, DEBUG_GEAR } from '../src/systems/items.js';
import { playerStats } from '../src/systems/combat.js';
import { battleRulesOf, createCombatReactions } from '../src/systems/battleFlow.js';
import { createBattle, battleDeckFor, restoreBattle, rulesProblem, NO_RULES, BATTLE_ENERGY, MAX_RULE } from '../src/systems/battle.js';
import { battleCardDef } from '../src/data/battleCards.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import * as itemText from '../src/ui/itemText.js';
import { describeEvent } from '../src/ui/clockText.js';

const R = 40;
const world = createWorld('everwake', R);
const opts = { radius: R, makeWorld: () => world };
const inv = (game) => game.player.inventory;
const roundTrip = (game) => restoreGame(JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' }))), opts);

/** A battle against one wolf under `rules`, with `cards` as the whole deck. */
const fight = (rules, cards = { brace: 5 }) => createBattle({
  seedNumber: 7, origin: { q: 0, r: 0 },
  player: { health: 20, maxHealth: 20, attack: 3, defense: 0, cards },
  enemies: [{ id: 1, type: 'wolf', home: { q: 1, r: 0 } }],
  rules: { ...NO_RULES, ...rules },
});

// ---------------------------------------------------------------- the parts

test('every affix is valid, and gives only what gear may give', () => {
  assert.ok(GEAR_AFFIX_IDS.length >= 6);
  for (const id of GEAR_AFFIX_IDS) assert.deepEqual(validateAffix(GEAR_AFFIXES[id], SLOTS), [], id);
  for (const k of GEAR_RULES) assert.equal(BATTLE_RULE_DEFAULTS[k], 0, `${k} is a number rule of a battle`);
  // Prefixes come first: it is the order of a piece's id and name.
  const places = GEAR_AFFIX_IDS.map((id) => GEAR_AFFIXES[id].place);
  assert.deepEqual(places, [...places].sort());
  assert.equal(gearAffixDef('toString'), null);
  const base = { id: 'x', name: 'X', place: 'prefix', slots: ['weapon'], levels: [{ attack: 1 }] };
  assert.deepEqual(validateAffix(base, SLOTS), []);
  assert.ok(validateAffix({ ...base, id: 'x2' }, SLOTS).length > 0, 'letters only: an id is part of a piece’s id');
  assert.ok(validateAffix({ ...base, place: 'middle' }, SLOTS).some((p) => p.includes('prefix or suffix')));
  assert.ok(validateAffix({ ...base, slots: ['boots'] }, SLOTS).some((p) => p.includes('gear slots')));
  assert.ok(validateAffix({ ...base, levels: [] }, SLOTS).some((p) => p.includes('levels')));
  assert.ok(validateAffix({ ...base, levels: [{}] }, SLOTS).some((p) => p.includes('gives nothing')));
  assert.ok(validateAffix({ ...base, levels: [{ health: 3 }] }, SLOTS).some((p) => p.includes('unknown effect')));
  assert.ok(validateAffix({ ...base, levels: [{ rules: { noFlee: 1 } }] }, SLOTS).some((p) => p.includes('cannot change')));
  assert.ok(validateAffix({ ...base, levels: [{ rules: { energy: 0 } }] }, SLOTS).some((p) => p.includes('energy')));
  assert.ok(gearRulesProblems({}, 'x').length > 0);
});

test('a piece is its base and its affixes, written one way as its id', () => {
  assert.equal(gearKey('shortSword'), 'shortSword');
  assert.equal(gearKey('shortSword', ['keen']), 'shortSword+keen');
  assert.equal(gearKey('shortSword', [{ id: 'keen', level: 2 }]), 'shortSword+keen:2');
  // Whatever order they are given in, the id is the same.
  assert.equal(gearKey('shortSword', ['quickening', { id: 'keen', level: 3 }]), 'shortSword+keen:3+quickening');
  assert.equal(gearKey('shortSword', [{ id: 'keen', level: 3 }, 'quickening']), 'shortSword+keen:3+quickening');
  for (const [bad, why] of [
    [['herbs', ['keen']], /not gear/], [['nope', []], /not gear/], [['shortSword', ['nope']], /unknown affix/],
    [['shortSword', ['keen', 'keen']], /twice/], [['shortSword', ['sturdy']], /does not go on weapon/],
    [['shortSword', [{ id: 'keen', level: 4 }]], /no level 4/], [['shortSword', [{ id: 'keen', level: 0 }]], /no level 0/],
    [['shortSword', ['keen', 'serrated', 'cruel', 'quickening']], /at most/],
  ]) assert.throws(() => gearKey(...bad), why);
  assert.equal(gearProblem('shortSword', ['keen', 'serrated', 'quickening'].map((id) => ({ id, level: 1 }))), null);
  // Two prefixes and one suffix at most, so a name stays readable.
  assert.match(gearProblem('shortSword', ['keen', 'serrated', 'cruel'].map((id) => ({ id, level: 1 }))), /2 prefixes/);
  assert.match(gearProblem('ashStaff', ['quickening', 'marks'].map((id) => ({ id, level: 1 }))), /1 suffix/);
  assert.equal(MAX_AFFIXES, 3);

  const d = itemDef('shortSword+keen:2+quickening');
  assert.equal(d.id, 'shortSword+keen:2+quickening');
  assert.equal(d.base, 'shortSword');
  assert.deepEqual(d.affixes, [{ id: 'keen', level: 2 }, { id: 'quickening', level: 1 }]);
  assert.equal(d.name, 'Keen short sword of quickening');
  assert.equal(d.plural, 'Keen short swords of quickening');
  assert.equal(d.kind, 'weapon');
  assert.equal(d.attack, ITEMS.shortSword.attack + 2);
  assert.deepEqual(d.rules, { firstQuick: 1 });
  assert.equal(d.battleCards, ITEMS.shortSword.battleCards, 'the base’s cards');
  assert.equal(d.rarity, 'uncommon', 'number affixes only');
  assert.ok(Object.isFrozen(d) && Object.isFrozen(d.affixes) && Object.isFrozen(d.rules));
  assert.equal(itemDef('shortSword+keen:2+quickening'), d, 'one definition for one id');
  assert.equal(slotOf(d.id), 'weapon');
  assert.equal(baseOf(d.id), 'shortSword');
  assert.equal(baseOf('herbs'), 'herbs');
  assert.equal(itemDef('ringMail+sturdy+barbed+warding').name, 'Sturdy barbed ring mail of warding');
  assert.equal(itemDef('ashStaff+quickening+marks'), null, 'two suffixes');
  // Rarity is what a piece carries, not how much.
  assert.deepEqual([
    { base: 'shortSword' }, { base: 'shortSword', affixes: [{ id: 'keen', level: 3 }, { id: 'serrated', level: 2 }, { id: 'marks', level: 3 }] },
    { base: 'shortSword', affixes: [{ id: 'rending' }] }, { base: 'shortSword', affixes: [{ id: 'rending' }, { id: 'keen' }] },
    { base: 'shortSword', affixes: [{ id: 'rending' }, { id: 'opening' }] }, { base: 'emberblade' },
  ].map(gearRarity), ['common', 'uncommon', 'rare', 'rare', 'epic', 'legendary']);

  // Not pieces: anything not written the one way.
  for (const bad of ['shortSword+', 'shortSword+keen:1', 'shortSword+quickening+keen', 'shortSword+keen+keen', 'shortSword+sturdy',
    'herbs+keen', 'shortSword+keen:9', 'shortSword+nope', '+keen', 'shortSword+keen:2:2', 'toString+keen', 'shortSword + keen']) {
    assert.equal(itemDef(bad), null, bad);
  }
  assert.equal(itemDef(null), null);
  // Ids are letters only, so the separator is never part of one.
  for (const id of ITEM_IDS) assert.match(id, /^[A-Za-z]+$/);
  assert.ok(validateItem({ id: 'a+b', name: 'X', about: 'x', kind: 'material' }).some((p) => p.includes('letters only')));
});

test('every affix makes a piece on every base of its slots, at every level', () => {
  // (Not a legendary, nor a piece the land made: they carry nothing. A link goes with a rider, the first that fits.)
  const gear = ITEM_IDS.filter((id) => SLOTS.includes(ITEMS[id].kind) && !ITEMS[id].legendary && !ITEMS[id].wonder);
  const riderFor = (slot) => GEAR_AFFIX_IDS.find((r) => GEAR_AFFIXES[r].kind === 'rider' && GEAR_AFFIXES[r].slots.includes(slot));
  let made = 0;
  for (const id of GEAR_AFFIX_IDS) {
    const a = GEAR_AFFIXES[id];
    for (const base of gear) {
      for (let level = 1; level <= a.levels.length; level++) {
        const parts = [{ id, level }, ...(a.kind === 'link' ? [{ id: riderFor(ITEMS[base].kind) }] : [])];
        if (!a.slots.includes(ITEMS[base].kind)) { assert.throws(() => gearKey(base, parts)); continue; }
        const d = itemDef(gearKey(base, parts));
        assert.ok(d, `${base} ${id} ${level}`);
        assert.deepEqual(validateItem(d), [], d.id);
        assert.ok(!/undefined|NaN/.test(`${d.name} ${itemText.bonusText(d.id)}`), d.id);
        // (A rider the base already has, counted once, adds nothing, and is never rolled on it: below.)
        if (!addsNothing(base, id, level)) assert.notEqual(itemText.bonusText(d.id), itemText.bonusText(base), `${d.id} says what it adds`);
        made += 1;
      }
    }
  }
  assert.ok(made > 50);
});

test('a rider a weapon already has is never rolled on it', () => {
  assert.deepEqual(['javelins', 'pitchHook', 'duellingBlade', 'quarterstaff'].map((b) => GEAR_AFFIX_IDS.filter((id) => GEAR_AFFIXES[id].slots.includes('weapon') && addsNothing(b, id))),
    [['reaching'], [], [], ['bright']], 'Searing (+2) still adds to the pitch hook’s own Burn 1, and the opening (+3) to the duelling blade’s own +2');
  for (let u = 0; u < 3000; u++) {
    const d = itemDef(rollGear(u, 'deep', { slot: 'weapon', grade: 'link' }));
    for (const a of d.affixes ?? []) assert.ok(!addsNothing(d.base, a.id, a.level), d.id);
  }
});

// ---------------------------------------------------------------- held and worn

test('a built piece is carried, stacked, worn and taken off like any item', () => {
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const keen = gearKey('shortSword', [{ id: 'keen', level: 2 }]);
  const mail = gearKey('ringMail', ['sturdy']);
  addItem(inv(game), keen, 2);
  addItem(inv(game), mail, 1);
  addItem(inv(game), 'shortSword', 1);
  assert.throws(() => addItem(inv(game), 'shortSword+nope', 1), /unknown item/);
  assert.equal(countOf(inv(game), keen), 2, 'the same parts are the same item');
  assert.equal(countOf(inv(game), 'shortSword'), 1, 'a plain one is another');

  // The pack lists a plain piece before its built ones, by base in item order.
  const listed = inventoryView(game).items.map((e) => e.item);
  assert.deepEqual(listed, ['rations', 'healingPotion', 'shortSword', keen, mail]);
  assert.deepEqual(sortItems([mail, keen, 'herbs', 'shortSword']), ['herbs', 'shortSword', keen, mail]);

  const r = turns.perform(game, { type: 'equip', item: keen });
  assert.ok(r.ok);
  assert.equal(equippedIn(inv(game), 'weapon'), keen);
  assert.equal(countOf(inv(game), keen), 1);
  assert.equal(countOf(inv(game), 'huntingKnife'), 1, 'the knife went back in the pack');
  assert.deepEqual(equipmentBonus(inv(game)), { attack: 5, defense: 1 });
  assert.equal(playerStats(game.player).attack, PLAYER_BASE.attack + 5);
  const said = r.events.map(describeEvent).find((s) => s && s.includes('equip'));
  assert.equal(said, 'You equip the keen short sword (hunting knife put away) · Attack 9 · Defence 1');
  assert.ok(turns.perform(game, { type: 'equip', item: mail }).ok);
  assert.deepEqual(equipmentBonus(inv(game)), { attack: 5, defense: 3 });
  assert.deepEqual(turns.perform(game, { type: 'equip', item: keen }).reason, 'alreadyEquipped');
  // The deck is the bases’ cards: affixes add none.
  assert.deepEqual(battleDeckFor(inv(game)), { ...ITEMS.shortSword.battleCards, ...ITEMS.ringMail.battleCards });
  assert.ok(turns.perform(game, { type: 'unequip', slot: 'weapon' }).ok);
  assert.equal(countOf(inv(game), keen), 2);

  // Through a save.
  equip(inv(game), keen);
  const back = roundTrip(game);
  assert.ok(back.ok, back.error);
  assert.equal(equippedIn(inv(back.game), 'weapon'), keen);
  assert.equal(countOf(inv(back.game), keen), 1);
  // A save naming a piece that cannot be is refused.
  const data = JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' })));
  data.player.inventory.items['shortSword+sturdy'] = 1;
  assert.match(restoreGame(data, opts).error, /unknown shortSword\+sturdy/);
  delete data.player.inventory.items['shortSword+sturdy'];
  data.player.inventory.equipped.armor = keen;
  assert.match(restoreGame(data, opts).error, /cannot wear/);
  assert.throws(() => createInventory({ equipped: { armor: keen } }), RangeError);
  unequip(inv(game), 'weapon');
});

test('a loot table may hold a built piece', () => {
  assert.deepEqual(validateLootTable([[1, { 'shortSword+keen': 1 }]], 't'), []);
  assert.ok(validateLootTable([[1, { 'shortSword+sturdy': 1 }]], 't').some((p) => p.includes('unknown item')));
});

// ---------------------------------------------------------------- passive effects

test('the gear worn adds to the rules a fight is fought under, with the relics', () => {
  const game = createGame(world);
  assert.deepEqual(battleRulesOf(game), { ...NO_RULES, halfHeal: [] }, 'starting gear changes nothing');
  assert.deepEqual(gearRules(inv(game)), {});
  const sword = gearKey('shortSword', ['serrated', { id: 'quickening', level: 2 }]);
  const mail = gearKey('ringMail', [{ id: 'stalwart', level: 2 }, 'barbed', { id: 'warding', level: 2 }]);
  for (const id of [sword, mail]) { addItem(inv(game), id, 1); equip(inv(game), id); }
  // (Ring mail's own rule is among them: Guard gives 1 more.)
  assert.deepEqual(gearRules(inv(game)), { firstQuick: 2, blockPlus: 2, guardPlus: 1, startWard: 4, thorns: 1, bleedPlus: 1 });
  assert.equal(gearRule(inv(game), 'firstQuick'), 2);
  assert.equal(gearRule(inv(game), 'noFlee'), 0);
  const rules = battleRulesOf(game);
  assert.deepEqual(rules, { ...NO_RULES, halfHeal: [], firstQuick: 2, blockPlus: 2, guardPlus: 1, startWard: 4, thorns: 1, bleedPlus: 1 });
  assert.equal(rulesProblem(rules), null);
  // Carried but not worn: nothing.
  unequip(inv(game), 'armor');
  assert.deepEqual(gearRules(inv(game)), { firstQuick: 2, bleedPlus: 1 });
  equip(inv(game), mail);
  // With a relic that sets the same rule, the two add up (Thornknot: thorns 1).
  game.player.relics = [{ id: 'thornknot', slotted: true }];
  assert.equal(battleRulesOf(game).thorns, 2);
  assert.deepEqual(battleRulesOf(game).halfHeal.length > 0, true, 'the relic’s own rules stay');
  // The pack says what the gear does in a fight.
  const v = inventoryView(game);
  assert.deepEqual(v.passives, { firstQuick: 2, blockPlus: 2, guardPlus: 1, startWard: 4, thorns: 1, bleedPlus: 1 });
  assert.equal(itemText.describePassives(v.passives),
    'In a fight: your first 2 cards each fight don’t count, +2 block from block cards and Guard, +1 block from Guard, start each fight with Ward 4, an enemy that strikes you takes 1, +1 to Bleed you apply');
  assert.equal(itemText.describePassives({}), '');
  assert.equal(itemText.describeSlot('weapon', sword), 'Weapon: Serrated short sword of quickening (+3 attack, your first 2 cards each fight don’t count, +1 to Bleed you apply)');
  assert.equal(itemText.itemButton({ item: sword, count: 1, action: { type: 'equip' } }).label,
    'Equip serrated short sword of quickening: +3 attack, your first 2 cards each fight don’t count, +1 to Bleed you apply (one turn)');
  assert.equal(itemText.describeRules({ firstQuick: 1 })[0], 'your first card each fight doesn’t count');
  for (const k of GEAR_RULES) assert.ok(!/undefined/.test(itemText.describeRules({ [k]: 2 }).join()), k);
  assert.equal(itemText.describeRules({ draw: 1 })[0], '+1 card each turn');
  assert.equal(itemText.describeRules({ draw: 2 })[0], '+2 cards each turn');
});

test('a number rule never goes past the most a battle allows', () => {
  const game = createGame(world);
  const mail = gearKey('ringMail', [{ id: 'warding', level: 3 }]);
  addItem(inv(game), mail, 1);
  equip(inv(game), mail);
  game.player.relics = [{ id: 'wardensSeal', slotted: true }];
  const rules = battleRulesOf(game);
  assert.ok(rules.startWard <= MAX_RULE);
  assert.equal(rulesProblem(rules), null);
});

test('in the fight: the first cards that don’t count, Focus from the start, more from block cards', () => {
  const brace = battleCardDef('brace').block;
  // The fight's first cards don't count towards the turn's two; they are paid for like any other.
  let b = fight({ firstQuick: 1 });
  assert.deepEqual([b.player().energy, b.turnState().free], [BATTLE_ENERGY, 1]);
  for (let i = 0; i < 3; i++) assert.ok(b.act({ type: 'card', index: 0 }).ok);
  assert.deepEqual([b.player().energy, b.player().played, b.turnState().free], [BATTLE_ENERGY - 3, 2, 0]);
  b.act({ type: 'endTurn' });
  b.act({ type: 'card', index: 0 });
  b.act({ type: 'card', index: 0 });
  assert.equal(b.check({ type: 'card', index: 0 }).reason, 'cardLimit', 'the turns after are as ever');
  assert.equal(fight({ slowStart: 1 }).player().energy, BATTLE_ENERGY - 1, 'a slow start is its own rule');
  assert.equal(fight({}).player().energy, BATTLE_ENERGY);
  // Focus from the start: a spell deals that much more.
  b = fight({ startFocus: 2 }, { spark: 5 });
  assert.equal(b.player().focus, 2);
  const spark = battleCardDef('spark').attack.bonus;
  assert.equal(b.previewOn({ type: 'card', index: 0 }, 1).damage, spark + 2);
  assert.equal(fight({}, { spark: 5 }).previewOn({ type: 'card', index: 0 }, 1).damage, spark);
  // Block cards give more.
  b = fight({ blockPlus: 2 });
  b.act({ type: 'card', index: 0 });
  assert.equal(b.player().block, brace + 2);
  b = fight({ blockPlus: 1, blockLess: 1 });
  b.act({ type: 'card', index: 0 });
  assert.equal(b.player().block, brace);
  // Through a battle's own save.
  b = fight({ firstQuick: 1, startFocus: 1, blockPlus: 1 });
  const back = restoreBattle(JSON.parse(JSON.stringify(b.serialize())), 7);
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.battle.rules(), b.rules());
  assert.equal(back.battle.player().focus, 1);
});

test('a battle saved before a rule existed loads with that rule as it is by default', () => {
  const b = fight({ thorns: 1 });
  const data = JSON.parse(JSON.stringify(b.serialize()));
  for (const k of ['firstQuick', 'startFocus', 'blockPlus']) delete data.rules[k];
  const back = restoreBattle(data, 7);
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.battle.rules(), { ...NO_RULES, halfHeal: [], thorns: 1 });
  data.rules.nope = 1;
  assert.equal(restoreBattle(data, 7).ok, false);
});

test('a real fight starts under the gear’s rules', () => {
  const game = createGame(world);
  const staff = gearKey('ashStaff', ['keen', { id: 'marks', level: 2 }]);
  addItem(inv(game), staff, 1);
  equip(inv(game), staff);
  const rules = battleRulesOf(game);
  const b = createBattle({
    seedNumber: 3, origin: { q: 0, r: 0 },
    player: { health: 20, maxHealth: 20, attack: playerStats(game.player).attack, defense: 1, cards: battleDeckFor(inv(game)) },
    enemies: [{ id: 1, type: 'wolf', home: { q: 1, r: 0 } }], rules,
  });
  assert.equal(b.player().focus, 2);
  assert.equal(b.player().energy, BATTLE_ENERGY);
});

// ---------------------------------------------------------------- the testing aid

test('?debug=gear: a few built pieces in the pack, each one a real piece', () => {
  const game = createGame(world);
  const ids = fillDebugGear(game);
  assert.equal(ids.length, DEBUG_GEAR.length);
  for (const id of ids) {
    assert.ok(itemDef(id)?.affixes.length > 0, id);
    assert.equal(countOf(inv(game), id), 1);
  }
  assert.ok(roundTrip(game).ok);
});

// ---------------------------------------------------------------- lost and reported

test('a built piece is left in the remains on a defeat, and named in the report', async () => {
  const { finishExpedition, lastReport } = await import('../src/systems/expedition.js');
  const { defeat } = await import('../src/systems/combat.js');
  const { remainsOf } = await import('../src/systems/leads.js');
  const { reportRows } = await import('../src/ui/expeditionText.js');
  const game = createGame(world);
  const worn = gearKey('shortSword', ['keen']);
  const spare = gearKey('ringMail', ['warding']);
  addItem(inv(game), worn, 1);
  equip(inv(game), worn);
  addItem(inv(game), spare, 2);
  const { hexDistance, hexNeighbor } = await import('../src/world/hex.js');
  const far = [...world.pois].sort((x, y) => hexDistance(y, world.sanctuary) - hexDistance(x, world.sanctuary))[0];
  game.player.position = [0, 1, 2, 3, 4, 5].map((d) => hexNeighbor(far, d)).find((h) => world.isWalkable(h) && !world.poiAt(h));
  finishExpedition(game, defeat(game, null));
  const r = remainsOf(game)[0];
  assert.ok(r, "remains were left");
  {
    assert.equal(r.equipped.weapon, worn);
    assert.equal(r.items[spare], 2);
  }
  const pack = reportRows(lastReport(game)).find((x) => x.key === 'pack');
  assert.match(pack.value, /keen short sword \(worn\)/);
  assert.match(pack.value, /2 ring mail of warding/);
  const back = roundTrip(game);
  assert.ok(back.ok, back.error);
});
