/**
 * Step 4 (docs/COMBAT_OVERHAUL.md §7): loot that changes what you do. Riders,
 * links and legendaries are number rules (data/gearAffixes.js, counted once
 * across pieces), Kindled cards spend Glow, and gear rolls by grade.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { hashInts } from '../src/core/rng.js';
import { ITEMS, LEGENDARY_IDS, gearKey, gearProblem, itemDef, rarityOf, validateItem } from '../src/data/items.js';
import { GEAR_AFFIXES, GEAR_AFFIX_IDS, ONCE_RULES, RIDER_SHORT_MAX, affixKind } from '../src/data/gearAffixes.js';
import { GEAR_LOOT, GRADES, rollGear, resolveGear, rollLegendary } from '../src/data/gearLoot.js';
import { BATTLE_CARDS, GLOW_START, GLOW_MAX, BAR, cardAs, kindledAs, validateBattleCard } from '../src/data/battleCards.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { RANKS } from '../src/data/elites.js';
import { createBattle, restoreBattle, NO_RULES, CARD_LIMIT, KEEP, BATTLE_HAND, BATTLE_SAVE_VERSION } from '../src/systems/battle.js';
import { createInventory, equip, addItem, gearRule } from '../src/systems/inventory.js';
import { rollEliteGear, rollLootEntry } from '../src/world/enemyPlacement.js';
import { damageOf } from '../src/systems/combat.js';
import { toBattleAction, fromBattleAction } from '../src/systems/battleFlow.js';
import { RULE_LINES, ridersOf, bonusText } from '../src/ui/itemText.js';

const O = hex(3, 3);
const SEED = 4242;
const you = (over = {}) => ({ health: 40, maxHealth: 40, attack: 4, defense: 1, cards: {}, pack: {}, ...over });
const enemy = (type, id = 1, over = {}) => ({ id, type, home: hex(4 + id, 3), ...over });
const rulesWith = (over) => ({ ...NO_RULES, halfHeal: [], ...over });
const big = (type) => { const h = ENEMY_TYPES[type].health + 12; return { maxHealth: h, health: h }; };
const foe = (b, id = 1) => b.enemies().find((e) => e.id === id);
const glowIn = (r) => r.events.filter((e) => e.type === 'battleGlow');

/** A battle whose hand is exactly `cards`, nothing left to draw, under `rules`; `change(data)` edits its save form first. */
function fight(cards = [], { rules = {}, player = {}, enemies = [enemy('wolf', 1, big('wolf'))], change = () => {} } = {}) {
  const counts = {};
  for (const c of cards) counts[c] = (counts[c] ?? 0) + 1;
  const b = createBattle({ seedNumber: SEED, origin: O, player: you({ ...player, cards: counts }), enemies, rules: rulesWith(rules) });
  const data = b.serialize();
  data.hand = cards.slice();
  data.draw = [];
  data.discard = [];
  change(data);
  const r = restoreBattle(data, SEED);
  assert.ok(r.ok, r.error);
  return r.battle;
}
/** Enemy `id`'s save form, changed (for a wound, a status or block held). */
const setFoe = (id, over) => (data) => Object.assign(data.enemies.find((e) => e.id === id), over);

// ---------------------------------------------------------------- data

test('riders and links: one level, one rule counted once, a short of 10 characters or fewer, and the right place', () => {
  const riders = GEAR_AFFIX_IDS.filter((id) => affixKind(id) === 'rider');
  const links = GEAR_AFFIX_IDS.filter((id) => affixKind(id) === 'link');
  assert.deepEqual(riders, ['rending', 'searing', 'prying', 'reaching', 'heavy', 'bracing', 'hallowed', 'trimmed', 'bright', 'echoing', 'lamplit', 'flaring', 'sigiled', 'rooted']);
  assert.deepEqual(links, ['vigil', 'opening', 'embers', 'reckoning', 'wick', 'riposte']);
  for (const id of [...riders, ...links]) {
    const d = GEAR_AFFIXES[id];
    assert.equal(d.levels.length, 1, id);
    assert.ok(d.short.length >= 1 && d.short.length <= RIDER_SHORT_MAX, `${id}: ${d.short}`);
    assert.equal(d.place, d.kind === 'rider' ? 'prefix' : 'suffix', id);
    const [rule] = Object.keys(d.levels[0].rules);
    assert.ok(ONCE_RULES.includes(rule), id);
    assert.equal(typeof RULE_LINES[rule], 'function', `${rule} has a line`);
  }
  // The plan's slots.
  const slots = Object.fromEntries([...riders, ...links].map((id) => [id, GEAR_AFFIXES[id].slots.join(' ')]));
  assert.deepEqual(slots, {
    rending: 'weapon', searing: 'weapon offhand', prying: 'weapon', reaching: 'weapon', heavy: 'weapon', bracing: 'armor offhand', hallowed: 'armor offhand',
    trimmed: 'offhand charm', bright: 'weapon charm', echoing: 'weapon', vigil: 'armor offhand', opening: 'weapon', embers: 'weapon charm', reckoning: 'weapon charm',
    lamplit: 'charm offhand', flaring: 'charm weapon', sigiled: 'charm armor', rooted: 'armor', wick: 'charm offhand', riposte: 'armor offhand',
  });
  for (const rule of ONCE_RULES) assert.ok(RULE_LINES[rule], rule);
});

test('a piece carries one rider and one link at most, a link only with a rider, and a legendary nothing', () => {
  assert.equal(gearProblem('shortSword', [{ id: 'rending', level: 1 }]), null);
  assert.equal(gearProblem('shortSword', [{ id: 'rending', level: 1 }, { id: 'opening', level: 1 }, { id: 'keen', level: 2 }]), null);
  assert.match(gearProblem('shortSword', [{ id: 'rending', level: 1 }, { id: 'heavy', level: 1 }]), /one rider/);
  assert.match(gearProblem('shortSword', [{ id: 'opening', level: 1 }]), /link needs a rider/);
  assert.match(gearProblem('shortSword', [{ id: 'rending', level: 1 }, { id: 'opening', level: 1 }, { id: 'marks', level: 1 }]), /suffix/);
  assert.match(gearProblem('emberblade', [{ id: 'keen', level: 1 }]), /legendary/);
  assert.equal(gearProblem('shortSword', [{ id: 'rending', level: 2 }]), 'rending has no level 2');
  assert.equal(itemDef('shortSword+opening'), null);
  assert.equal(itemDef('shortSword+rending+heavy'), null);
  assert.equal(itemDef('shortSword+rending+opening').name, 'Rending short sword of the opening');
});

test('rarity is what a piece carries: plain, number affixes, a rider, a rider and a link, a legendary', () => {
  assert.deepEqual(['shortSword', 'shortSword+keen', 'shortSword+keen:3+serrated:2+marks:3', 'shortSword+rending', 'shortSword+keen+rending', 'shortSword+rending+opening', 'emberblade']
    .map(rarityOf), ['common', 'uncommon', 'uncommon', 'rare', 'rare', 'epic', 'legendary']);
});

test('the five legendaries: hand-made bases with their rules, never in a roll', () => {
  assert.deepEqual(LEGENDARY_IDS, ['twinWick', 'stormLantern', 'gamblersKnuckle', 'knottedCord', 'emberblade']);
  assert.deepEqual(LEGENDARY_IDS.map((id) => [ITEMS[id].kind, ITEMS[id].rules]), [
    ['charm', { bothHands: 1, blockPlus: 1 }], ['offhand', { steadyGlow: 1, guardPlus: 4 }], ['charm', { cardsMore: 1, draw: 1 }], ['charm', { keepMore: 1, blockPlus: 1 }], ['weapon', { spellAttack: 3 }],
  ]);
  for (const id of LEGENDARY_IDS) assert.deepEqual(validateItem(ITEMS[id]), [], id);
  for (const tier of Object.keys(GEAR_LOOT)) for (const [, base] of GEAR_LOOT[tier].bases) assert.ok(!ITEMS[base].legendary, `${tier}: ${base}`);
  for (let i = 0; i < 3000; i++) for (const tier of ['inner', 'mid', 'deep']) assert.notEqual(rarityOf(rollGear(hashInts(i, 9), tier)), 'legendary');
  assert.match(bonusText('gamblersKnuckle'), /play 3 cards a turn/);
  assert.deepEqual(ridersOf('shortSword+rending+opening').map((r) => [r.kind, r.short]), [['rider', '+Bleed 3'], ['link', 'next +3']]);
  assert.deepEqual(ridersOf('emberblade'), []);
});

// ---------------------------------------------------------------- loot

test('gear rolls by grade: each tier near its weights, floors for elites and champions, a legendary from the warden', () => {
  const N = 4000;
  for (const tier of ['inner', 'mid', 'deep']) {
    const total = GEAR_LOOT[tier].grade.reduce((n, [w]) => n + w, 0);
    const want = Object.fromEntries(GRADES.map((g) => [g, (GEAR_LOOT[tier].grade.find(([, k]) => k === g)?.[0] ?? 0) / total]));
    const got = { plain: 0, rider: 0, link: 0 };
    for (let i = 0; i < N; i++) {
      const d = itemDef(rollGear(hashInts(i, 31, 7), tier));
      const kinds = (d.affixes ?? []).map((a) => affixKind(a.id));
      got[kinds.includes('link') ? 'link' : kinds.includes('rider') ? 'rider' : 'plain'] += 1;
    }
    for (const g of GRADES) assert.ok(Math.abs(got[g] / N - want[g]) < 0.03, `${tier} ${g}: ${got[g] / N} against ${want[g]}`);
  }
  // Floors: an elite's piece carries a rider, a champion's a link too (or is a legendary).
  assert.deepEqual([RANKS.elite.gear.grade, RANKS.champion.gear.grade, !!RANKS.champion.gear.legendary], ['rider', 'link', true]);
  let legendaries = 0;
  for (let i = 0; i < 400; i++) {
    const home = { q: i, r: -i };
    assert.ok(['rare', 'epic'].includes(rarityOf(rollEliteGear(11, { type: 'wolf', home, elite: ['enraged'] }))));
    const champ = rollEliteGear(11, { type: 'wolf', home, elite: ['enraged', 'warded'] });
    if (rarityOf(champ) === 'legendary') legendaries += 1;
    else assert.equal(rarityOf(champ), 'epic', champ);
  }
  assert.ok(legendaries > 50 && legendaries < 110, `about 1 in 5 champions: ${legendaries} of 400`);
  // The stair warden always leaves one, by hash.
  for (let i = 0; i < 30; i++) {
    const entry = rollLootEntry(i, { type: 'stairWarden', home: { q: i, r: 2 } });
    assert.equal(Object.keys(entry).filter((k) => LEGENDARY_IDS.includes(k)).length, 1, JSON.stringify(entry));
  }
  assert.deepEqual(new Set(Array.from({ length: 200 }, (_, i) => rollLegendary(hashInts(i, 5)))), new Set(LEGENDARY_IDS), 'each can come');
  assert.deepEqual(resolveGear({ healingPotion: 1 }, 5), { healingPotion: 1 });
  assert.throws(() => rollGear(1, 'mid', { grade: 'golden' }));
});

test('across pieces a rule counted once is its highest, not the sum; number rules still add', () => {
  const inv = createInventory();
  for (const id of ['shortSword+searing+embers', 'buckler+searing', 'ironRing+trimmed+embers', 'ringMail+stalwart']) { addItem(inv, id, 1); equip(inv, id); }
  assert.equal(gearRule(inv, 'attackBurn'), 2, 'two Searing pieces burn 2, not 4');
  assert.equal(gearRule(inv, 'secondEdge'), 2, 'embers twice gives 2, not 4');
  assert.equal(gearRule(inv, 'blockPlus'), 1 + 1, 'Stalwart and the iron ring add');
});

// ---------------------------------------------------------------- riders

test('Rending: an Attack past block adds Bleed 2 (and bleedPlus) to an enemy that isn’t bleeding', () => {
  const b = fight([], { rules: { attackBleed: 2, bleedPlus: 1 } });
  const r = b.act({ type: 'attack', target: 1 });
  const st = r.events.find((e) => e.type === 'battleStatus');
  assert.deepEqual([st.status, st.amount, st.bar, st.rider, foe(b).bleed], ['bleed', 3, 'attack', 'attackBleed', 3]);
  // Already bleeding: none. Held by block: none.
  assert.equal(fight([], { rules: { attackBleed: 2 }, change: setFoe(1, { bleed: 1 }) }).act({ type: 'attack', target: 1 }).events.some((e) => e.type === 'battleStatus'), false);
  assert.equal(fight([], { rules: { attackBleed: 2 }, change: setFoe(1, { block: 30 }) }).act({ type: 'attack', target: 1 }).events.some((e) => e.type === 'battleStatus'), false);
});

test('Searing: past block adds Burn 2; Prying Exposes the enemy, block held or not, without boosting the blow', () => {
  const b = fight([], { rules: { attackBurn: 2, burnPlus: 1 } });
  b.act({ type: 'attack', target: 1 });
  assert.equal(foe(b).burn, 3);
  const plain = fight([], { change: setFoe(1, { block: 1 }) }).act({ type: 'attack', target: 1 }).events[0].damage;
  const p = fight([], { rules: { attackExpose: 1 }, change: setFoe(1, { block: 1 }) });
  const r = p.act({ type: 'attack', target: 1 });
  assert.equal(r.events[0].damage, plain, 'the blow is not boosted');
  assert.equal(foe(p).exposed, 1);
  const none = fight([], { rules: { attackExpose: 1 } });
  none.act({ type: 'attack', target: 1 });
  assert.equal(foe(none).exposed, 1, 'no block held: Exposed all the same');
});

test('Reaching: a countering enemy doesn’t answer the Attack; Heavy: 2 more on the first hit of a Staggered enemy', () => {
  const skel = [enemy('skeleton', 1, big('skeleton'))];
  assert.ok(fight([], { enemies: skel }).act({ type: 'attack', target: 1 }).events.some((e) => e.counter), 'a parry answers');
  assert.ok(!fight([], { enemies: skel, rules: { attackReach: 1 } }).act({ type: 'attack', target: 1 }).events.some((e) => e.counter), 'not with reach');
  const base = fight([], { change: setFoe(1, { staggered: 1 }) }).act({ type: 'attack', target: 1 }).events[0];
  const heavy = fight([], { rules: { attackStagger: 2 }, change: setFoe(1, { staggered: 1 }) }).act({ type: 'attack', target: 1 }).events[0];
  assert.equal(heavy.damage, base.damage + 2);
  assert.equal(heavy.sum.edge, 2);
  assert.equal(fight([], { rules: { attackStagger: 2 } }).act({ type: 'attack', target: 1 }).events[0].damage, base.damage, 'not Staggered: nothing');
});

test('Bracing, Hallowed and Trimmed: Guard gives more block if you hold none, Ward, and more Glow', () => {
  const b = fight([], { rules: { guardFirst: 2, guardWard: 1, guardGlow: 1 } });
  assert.equal(b.turnState().guard, BAR.guard.block + 2);
  const r = b.act({ type: 'guard' });
  assert.deepEqual([b.player().block, b.player().ward, b.player().glow], [BAR.guard.block + 2, 1, GLOW_START + 2]);
  assert.ok(r.events.some((e) => e.type === 'battleBuff' && e.buff === 'ward' && e.bar === 'guard'));
  const held = fight([], { rules: { guardFirst: 2 }, change: (d) => { d.player.block = 3; } });
  held.act({ type: 'guard' });
  assert.equal(held.player().block, 3 + BAR.guard.block, 'holding block: no more');
});

test('Bright starts a fight with more Glow; Echoing gives Glow back when the Skill kills', () => {
  assert.equal(fight([], { rules: { glowStart: 1 } }).player().glow, GLOW_START + 1);
  assert.equal(createBattle({ seedNumber: SEED, origin: O, player: you(), enemies: [enemy('wolf')], rules: rulesWith({ glowStart: 9 }) }).player().glow, GLOW_MAX);
  const low = { health: 2 };
  const b = fight([], { player: { weapon: 'hatchet' }, rules: { skillKillGlow: 1 }, enemies: [enemy('wolf', 1, low), enemy('wolf', 2)], change: (d) => { d.player.glow = 3; } });
  const r = b.act({ type: 'skill', target: 1 });
  assert.deepEqual(glowIn(r).map((e) => [e.why, e.change]), [['skill', -3], ['kill', 1]]);
  const miss = fight([], { player: { weapon: 'hatchet' }, rules: { skillKillGlow: 1 }, enemies: [enemy('wolf', 1, big('wolf'))], change: (d) => { d.player.glow = 3; } });
  assert.deepEqual(glowIn(miss.act({ type: 'skill', target: 1 })).map((e) => e.why), ['skill']);
});

// ---------------------------------------------------------------- links

test('the vigil: after Guard the next card costs 1 less and doesn’t count, not a quick card, a pouch card or the Skill', () => {
  const b = fight(['holdFast', 'stab', 'slash', 'slash'], { rules: { guardFree: 1 }, player: { pouch: [{ id: 'throwingAxe', charges: 2 }] } });
  b.act({ type: 'guard' });
  assert.equal(b.turnState().links.free, true);
  assert.deepEqual(b.handCards().map((c) => c.free), [1, 0, 1, 1]);
  b.act({ type: 'card', index: 1, target: 1 }); // Stab: quick, so it leaves the link alone
  b.act({ type: 'pouch', index: 0, target: 1 }); // and a pouch card
  assert.equal(b.player().free, true);
  const energy = b.player().energy;
  b.act({ type: 'card', index: 0 }); // Hold Fast: 2 energy, 1 with the link
  assert.deepEqual([b.player().energy, b.player().played, b.player().free], [energy - 1, 0, false]);
  // It is played with one energy short, and with the turn's cards played.
  const tight = fight(['holdFast'], { rules: { guardFree: 1 }, change: (d) => { d.player.energy = 1; d.player.played = CARD_LIMIT; } });
  assert.equal(tight.check({ type: 'card', index: 0 }).reason, 'cardLimit');
  tight.act({ type: 'guard' });
  assert.ok(tight.act({ type: 'card', index: 0 }).ok);
  assert.equal(tight.player().energy, 0);
});

test('the opening: after Attack the next striking card deals 2 more on its first hit; a spell or a block card waits', () => {
  const plain = fight(['flurry']).act({ type: 'card', index: 0, target: 1 }).events.filter((e) => e.type === 'battleStrike')[0].damage;
  const b = fight(['brace', 'spark', 'flurry'], { rules: { attackEdge: 2 } });
  b.act({ type: 'attack', target: 1 });
  assert.deepEqual(b.handCards().map((c) => c.edge), [0, 0, 2]);
  b.act({ type: 'card', index: 0 }); // Brace
  b.act({ type: 'card', index: 0, target: 1 }); // Spark: a spell
  assert.equal(b.player().edge, true, 'still waiting');
  const r = b.act({ type: 'card', index: 0, target: 1 }); // Flurry (a third card: the first two counted? Brace and Spark do)
  assert.ok(!r.ok && r.reason === 'cardLimit', 'two cards a turn still');
  const c = fight(['flurry'], { rules: { attackEdge: 2 } });
  c.act({ type: 'attack', target: 1 });
  const hits = c.act({ type: 'card', index: 0, target: 1 }).events.filter((e) => e.type === 'battleStrike');
  assert.equal(hits[0].damage, plain + 2, 'first hit only (one strike event, its first hit)');
  assert.equal(hits[0].sum.edge, 2);
  assert.equal(c.player().edge, false);
});

test('embers: the turn’s second hand card gives 1 Glow if it cost 2 or more; the reckoning: after the Skill, the next block card gives 3 more', () => {
  const b = fight(['slash', 'holdFast'], { rules: { secondGlow: 1 } });
  b.act({ type: 'card', index: 0, target: 1 });
  const r = b.act({ type: 'card', index: 0 });
  assert.deepEqual(glowIn(r).map((e) => [e.why, e.change]), [['second', 1]]);
  const cheap = fight(['holdFast', 'slash'], { rules: { secondGlow: 1 } });
  cheap.act({ type: 'card', index: 0 });
  assert.deepEqual(glowIn(cheap.act({ type: 'card', index: 0, target: 1 })), [], 'the second cost 1');
  const s = fight(['slash', 'brace'], { player: { weapon: 'spear' }, rules: { skillBrace: 3 } });
  s.act({ type: 'skill' });
  assert.deepEqual(s.handCards().map((c) => c.brace), [0, 3]);
  s.act({ type: 'card', index: 0, target: 1 });
  const blocks = s.act({ type: 'card', index: 0 }).events.filter((e) => e.type === 'battleBlock');
  assert.equal(blocks[0].block, BATTLE_CARDS.brace.block + 3);
  assert.equal(s.player().brace, false);
});

test('links are cleared as a turn begins', () => {
  const b = fight(['slash', 'slash', 'slash', 'slash', 'slash', 'slash', 'slash', 'slash'], { rules: { attackEdge: 2 } });
  b.act({ type: 'attack', target: 1 });
  b.act({ type: 'endTurn' });
  assert.deepEqual(b.turnState().links, { free: false, edge: false, brace: false, wick: false, parry: false, spare: false });
});

// ---------------------------------------------------------------- legendaries

test('Twin-wick: Attack and Guard in one turn, no Glow from either (Trimmed included); the Skill still takes the whole bar', () => {
  const b = fight([], { player: { weapon: 'hatchet' }, rules: { bothHands: 1, guardGlow: 1 } });
  const a = b.act({ type: 'attack', target: 1 });
  const g = b.act({ type: 'guard' });
  assert.ok(a.ok && g.ok);
  assert.deepEqual([...glowIn(a), ...glowIn(g)], []);
  assert.equal(b.check({ type: 'attack', target: 1 }).reason, 'barUsed');
  assert.equal(b.check({ type: 'skill', target: 1 }).reason, 'barUsed');
  const s = fight([], { player: { weapon: 'hatchet' }, rules: { bothHands: 1 }, change: (d) => { d.player.glow = 3; } });
  s.act({ type: 'skill', target: 1 });
  assert.equal(s.check({ type: 'attack', target: 1 }).reason, 'barUsed');
  assert.equal(s.check({ type: 'guard' }).reason, 'barUsed');
  const t = s.turnState();
  assert.deepEqual([t.both, t.attackOpen, t.guardOpen, t.skillOpen], [true, false, false, false]);
});

test('Storm lantern: a blow takes no Glow; Gambler’s knuckle: three cards, one fewer drawn; Knotted cord: keep two, the second free', () => {
  const b = fight(['brace', 'brace', 'brace', 'brace', 'brace', 'brace'], { rules: { steadyGlow: 1 } });
  const r = b.act({ type: 'endTurn' });
  assert.ok(r.events.some((e) => e.type === 'battleEnemyAttack' && e.damage > 0));
  assert.equal(b.player().glow, GLOW_START + 1, 'only the energy left');
  assert.ok(!glowIn(r).some((e) => e.why === 'hit'));
  const g = createBattle({ seedNumber: SEED, origin: O, player: you({ cards: { slash: 9 } }), enemies: [enemy('wolf', 1, big('wolf'))], rules: rulesWith({ cardsMore: 1, drawLess: 1 }) });
  assert.equal(g.hand().length, BATTLE_HAND - 1);
  assert.equal(g.turnState().limit, CARD_LIMIT + 1);
  for (let i = 0; i < 3; i++) assert.ok(g.act({ type: 'card', index: 0, target: 1 }).ok, `card ${i + 1}`);
  const k = createBattle({ seedNumber: SEED, origin: O, player: you({ cards: { slash: 4, brace: 8 } }), enemies: [enemy('wolf', 1, big('wolf'))], rules: rulesWith({ keepMore: 1 }) });
  assert.equal(k.turnState().keep, KEEP + 1);
  assert.equal(k.check({ type: 'endTurn', keep: [0, 1, 2] }).reason, 'keepLimit');
  k.act({ type: 'endTurn', keep: [0, 1] });
  assert.equal(k.hand().length, BATTLE_HAND + 1, 'two kept, one draw given up');
});

test('Emberblade: the Attack is a spell of 3 and Focus: armour doesn’t turn it, a counter doesn’t answer it', () => {
  const skel = [enemy('skeleton', 1, big('skeleton'))];
  const b = fight([], { player: { weapon: 'emberblade', focus: 2 }, rules: { spellAttack: 3 }, enemies: skel });
  const p = b.preview({ type: 'attack', target: 1 });
  const r = b.act({ type: 'attack', target: 1 });
  assert.equal(r.events[0].damage, 3 + 2);
  assert.equal(r.events[0].sum.spell, true);
  assert.ok(!r.events.some((e) => e.counter));
  assert.equal(p.foes[1].damage, 5);
  assert.equal(b.turnState().verb, 'Sear');
  assert.ok(damageOf(4, ENEMY_TYPES.skeleton.defense) < 5, 'a plain strike would be turned');
});

// ---------------------------------------------------------------- Kindled cards

test('Kindled cards: the three, their honed forms, and validation', () => {
  for (const id of ['kindledRend', 'kindledBulwark', 'kindledCinder']) {
    const c = BATTLE_CARDS[id];
    assert.deepEqual([c.kind, c.tier, c.rarity, c.kindled.glow], ['technique', 2, 'rare', 1], id);
    assert.deepEqual(validateBattleCard(c), [], id);
  }
  assert.deepEqual([kindledAs(BATTLE_CARDS.kindledRend).bleed, kindledAs(cardAs('kindledRend', true)).bleed], [4, 6]);
  assert.deepEqual([kindledAs(BATTLE_CARDS.kindledBulwark).ward, kindledAs(BATTLE_CARDS.kindledBulwark).block], [3, 12]);
  assert.deepEqual([kindledAs(BATTLE_CARDS.kindledCinder).burn, BATTLE_CARDS.kindledCinder.cost, BATTLE_CARDS.kindledCinder.school], [5, 1, 'magic']);
  assert.equal(kindledAs(cardAs('kindledCinder', true)).burn, 8, 'the honed kindle is worth as much over its base as the plain one');
  assert.equal(kindledAs(BATTLE_CARDS.slash), BATTLE_CARDS.slash);
  const base = { ...BATTLE_CARDS.kindledRend, plus: undefined };
  assert.ok(validateBattleCard({ ...base, kindled: { glow: 0, bleed: 4 } }).some((p) => p.includes('glow')));
  assert.ok(validateBattleCard({ ...base, kindled: { glow: 1 } }).some((p) => p.includes('change something')));
  assert.ok(validateBattleCard({ ...base, kindled: { glow: 1, quick: true } }).some((p) => p.includes('change quick')));
  assert.ok(validateBattleCard({ ...base, about: 'Strike, and Bleed 3.' }).some((p) => p.includes('Kindled')));
});

test('a Kindled card with Glow spends it and plays kindled; without, or told kindle: false, it plays as written', () => {
  const b = fight(['kindledRend', 'kindledRend']);
  assert.equal(b.handCards()[0].kindle, 1);
  const r = b.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual(glowIn(r).map((e) => [e.why, e.change, e.card]), [['kindle', -1, 'kindledRend']]);
  assert.equal(foe(b).bleed, 4);
  const off = fight(['kindledRend']);
  off.act({ type: 'card', index: 0, target: 1, kindle: false });
  assert.deepEqual([off.player().glow, foe(off).bleed], [GLOW_START, 3]);
  const dark = fight(['kindledBulwark'], { change: (d) => { d.player.glow = 0; } });
  assert.equal(dark.handCards()[0].kindle, 0);
  dark.act({ type: 'card', index: 0 });
  assert.deepEqual([dark.player().block, dark.player().ward], [12, 0]);
  const lit = fight(['kindledBulwark']);
  lit.act({ type: 'card', index: 0 });
  assert.deepEqual([lit.player().block, lit.player().ward, lit.player().glow], [12, 3, GLOW_START - 1]);
  // `kindle` is for a hand card, and only false.
  assert.equal(fight(['kindledRend']).check({ type: 'card', index: 0, target: 1, kindle: true }).reason, 'badAction');
  assert.equal(fight([]).check({ type: 'guard', kindle: false }).reason, 'badAction');
  // Through the pipeline and back.
  const a = { type: 'card', index: 0, target: 1, kindle: false };
  assert.deepEqual(toBattleAction(fromBattleAction(a)), a);
});

// ---------------------------------------------------------------- saves

test('a save keeps the links, the hand cards played and the bar under Twin-wick; tampering is refused', () => {
  const b = fight(['slash', 'slash', 'brace'], { rules: { bothHands: 1, attackEdge: 2, guardFree: 1 } });
  b.act({ type: 'attack', target: 1 });
  b.act({ type: 'guard' });
  const data = JSON.parse(JSON.stringify(b.serialize()));
  assert.equal(data.version, BATTLE_SAVE_VERSION);
  assert.deepEqual([data.player.attacked, data.player.guarded, data.player.free, data.player.edge, data.player.brace, data.player.handPlays], [true, true, true, true, false, 0]);
  const back = restoreBattle(data, SEED);
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.battle.serialize(), b.serialize());
  const bad = (change, pattern) => {
    const d = JSON.parse(JSON.stringify(data));
    change(d);
    const r = restoreBattle(d, SEED);
    assert.equal(r.ok, false, String(pattern));
    assert.match(r.error, pattern);
  };
  bad((d) => { d.player.free = 'yes'; }, /free/);
  bad((d) => { d.player.handPlays = -1; }, /handPlays/);
  bad((d) => { delete d.player.edge; }, /edge/);
  bad((d) => { d.rules.guardFree = 0; }, /free has no Guard|rules/);
  bad((d) => { d.player.guarded = false; }, /free has no Guard/);
  bad((d) => { d.player.brace = true; }, /brace has no Skill/);
  bad((d) => { d.rules.bothHands = 0; }, /bar was used/);
  bad((d) => { d.version = BATTLE_SAVE_VERSION - 1; }, /version/);
});

test('Lamplit and Flaring spend 2 Glow, if there is enough, for more block or a harder Attack; Sigiled: the Skill gives Ward', () => {
  const glowAt = (n) => (d) => { d.player.glow = n; };
  const lamp = fight([], { rules: { guardSpend: 5 }, change: glowAt(3) });
  const g = lamp.act({ type: 'guard' });
  assert.equal(lamp.player().block, BAR.guard.block + 5);
  assert.deepEqual(glowIn(g).map((e) => [e.why, e.change]), [['lamplit', -2], ['guard', 1]]);
  const dim = fight([], { rules: { guardSpend: 5 }, change: glowAt(1) });
  dim.act({ type: 'guard' });
  assert.equal(dim.player().block, BAR.guard.block, 'too little Glow: plain Guard');
  const plain = fight([], { change: glowAt(3) }).act({ type: 'attack', target: 1 }).events.find((e) => e.type === 'battleStrike');
  const flare = fight([], { rules: { attackSpend: 4 }, change: glowAt(3) });
  assert.equal(flare.act({ type: 'attack', target: 1 }).events.find((e) => e.type === 'battleStrike').damage, plain.damage + 4);
  const sig = fight([], { player: { weapon: 'shortSword' }, rules: { skillWard: 2 }, change: glowAt(3) });
  const r = sig.act({ type: 'skill', target: 1 });
  assert.ok(r.ok, r.reason);
  assert.equal(sig.player().ward, 2);
  assert.ok(r.events.some((e) => e.type === 'battleBuff' && e.buff === 'ward' && e.bar === 'skill'));
});

test('Flaring still applies Rending and Searing when the Attack gets past block, even when it clears Chill', () => {
  const rules = { attackSpend: 3, attackBleed: 3, attackBurn: 2 };
  for (const { chill = 0, block = 0, bleed = 0, added } of [
    { added: { bleed: 3, burn: 2 } },
    { chill: 1, block: 1, added: { bleed: 3, burn: 2 } },
    { chill: 1, block: 30, added: {} },
    { bleed: 1, added: { burn: 2 } },
  ]) {
    const b = fight([], { rules, change(d) {
      Object.assign(d.player, { glow: 2, chill });
      Object.assign(d.enemies[0], { block, bleed });
    } });
    const attack = { type: 'attack', target: 1 };
    const shown = b.preview(attack);
    const r = b.act(attack);
    assert.ok(r.ok, r.reason);
    assert.equal(glowIn(r)[0].why, 'flaring');
    assert.equal(b.player().chill, 0);
    assert.deepEqual(shown.foes[1].status, added);
    assert.equal(foe(b).bleed, bleed + (added.bleed ?? 0));
    assert.equal(foe(b).burn, added.burn ?? 0);
  }
});

test('the wick: after the Skill, the next striking card deals 1 more for each Glow held, up to 4, once', () => {
  const at = (n) => (d) => { d.player.glow = n; };
  const base = fight(['slash'], { change: at(5) });
  const plain = base.act({ type: 'card', index: 0, target: 1 }).events.find((e) => e.type === 'battleStrike').damage;
  const w = fight(['slash', 'slash'], { player: { weapon: 'shortSword' }, rules: { skillWick: 1 }, change: at(5) });
  w.act({ type: 'skill', target: 1 });
  const held = w.player().glow;
  assert.deepEqual(w.handCards().map((c) => c.edge), [Math.min(held, 4), Math.min(held, 4)]);
  const hit = w.act({ type: 'card', index: 0, target: 1 }).events.find((e) => e.type === 'battleStrike');
  assert.equal(hit.damage, plain + Math.min(held, 4));
  assert.equal(w.player().wick, false);
  assert.deepEqual(w.handCards().map((c) => c.edge), [0], 'once');
});

test('the riposte: after Guard, the next answer to a blow misses; Rooted: Guard gives more while an enemy shows a charge or a heavy blow', () => {
  const skel = [enemy('skeleton', 1, big('skeleton'))];
  const open = fight(['slash'], { enemies: skel });
  open.act({ type: 'guard' });
  const hurt = open.player().health + open.player().block;
  open.act({ type: 'card', index: 0, target: 1 });
  const parried = fight(['slash'], { enemies: skel, rules: { guardParry: 1 } });
  parried.act({ type: 'guard' });
  assert.equal(parried.previewCounter(1)?.taken ?? 0, 0);
  const before = [parried.player().health, parried.player().block];
  parried.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual([parried.player().health, parried.player().block], before, 'the answer misses');
  assert.equal(parried.player().parry, false);
  assert.ok(open.player().health + open.player().block < hurt, 'without it the answer lands');
  // A boar second in line shows its charge on the first turn.
  const pack = [enemy('wolf', 1, big('wolf')), enemy('boar', 2, big('boar'))];
  const rooted = fight([], { enemies: pack, rules: { guardCharge: 4 } });
  assert.ok(rooted.enemies().some((e) => e.intent?.charge), 'a charge is shown');
  assert.equal(rooted.turnState().guard, BAR.guard.block + 4);
  // A boar alone winds up first: no charge and no heavy blow shown.
  assert.equal(fight([], { enemies: [enemy('boar', 1, big('boar'))], rules: { guardCharge: 4 } }).turnState().guard, BAR.guard.block, 'nothing heavy shown: nothing');
});

test('retuned (2026-12-20): Trimmed makes the Skill cheaper, Bright harder, Echoing’s Skill draws, embers lifts the second card, the vigil’s card doesn’t count but costs', () => {
  const at = (n) => (d) => { d.player.glow = n; };
  const cheap = fight([], { player: { weapon: 'hatchet' }, rules: { skillCheap: 1 } });
  assert.equal(cheap.turnState().skill.glow, 2, 'the hatchet’s Chop for 2, not 3');
  assert.equal(fight([], { player: { weapon: 'huntingKnife' }, rules: { skillCheap: 5 } }).turnState().skill.glow, 1, 'never under 1');
  const plainSkill = fight([], { player: { weapon: 'shortSword' }, change: at(3) }).act({ type: 'skill', target: 1 }).events.find((e) => e.type === 'battleStrike').damage;
  const bright = fight([], { player: { weapon: 'shortSword' }, rules: { skillEdge: 2 }, change: at(3) }).act({ type: 'skill', target: 1 }).events.find((e) => e.type === 'battleStrike').damage;
  assert.equal(bright, plainSkill + 2);
  const echo = fight(['slash', 'slash'], { player: { weapon: 'shortSword' }, rules: { skillDraw: 1 }, change: (d) => { d.player.glow = 3; d.hand = []; d.draw = ['slash']; } });
  const r = echo.act({ type: 'skill', target: 1 });
  assert.ok(r.events.some((e) => e.type === 'battleDraw' && e.drawn === 1), 'the Skill draws one');
  const two = fight(['slash', 'slash'], { rules: { secondEdge: 2 } });
  const first = two.act({ type: 'card', index: 0, target: 1 }).events.find((e) => e.type === 'battleStrike').damage;
  assert.equal(two.handCards()[0].edge, 2);
  assert.equal(two.act({ type: 'card', index: 0, target: 1 }).events.find((e) => e.type === 'battleStrike').damage, first + 2);
  const vigil = fight(['slash', 'slash', 'slash'], { rules: { guardSpare: 1 } });
  vigil.act({ type: 'guard' });
  assert.deepEqual(vigil.handCards().map((c) => [c.free, c.counts]), [[0, false], [0, false], [0, false]], 'full price, uncounted');
  const energy = vigil.player().energy;
  vigil.act({ type: 'card', index: 0, target: 1 });
  assert.equal(vigil.player().energy, energy - 1, 'it costs what it costs');
  assert.equal(vigil.turnState().played, 0, 'it doesn’t count');
  assert.deepEqual(vigil.handCards().map((c) => c.counts), [true, true], 'once');
  vigil.act({ type: 'card', index: 0, target: 1 });
  assert.ok(vigil.act({ type: 'card', index: 0, target: 1 }).ok, 'three cards this turn');
});

// ---------------------------------------------------------------- invariants

test('random seeded fights under every step 4 rule keep the turn’s invariants, and every save restores to the same fight', () => {
  const kits = [
    { attackBleed: 3, attackBurn: 2, attackExpose: 2, attackStagger: 3, guardFirst: 1, guardWard: 1, guardGlow: 1, glowStart: 1, skillKillGlow: 1, guardFree: 1, attackEdge: 3, secondGlow: 1, skillBrace: 5 },
    { bothHands: 1, steadyGlow: 1, cardsMore: 1, keepMore: 1, attackReach: 1, guardFree: 1 },
    { spellAttack: 3, drawLess: 1, cardsMore: 1, skillBrace: 5, attackEdge: 3 },
    { guardSpend: 4, attackSpend: 3, skillWard: 2, guardCharge: 4, skillWick: 1, guardParry: 1, attackEdge: 3, skillCheap: 1, skillEdge: 2, skillDraw: 1, secondEdge: 2, guardSpare: 1 },
  ];
  const deck = { kindledRend: 2, kindledBulwark: 2, kindledCinder: 2, slash: 2, brace: 2, holdFast: 1, stab: 1, hamstring: 1, flurry: 1 };
  let acted = 0;
  for (const [k, rules] of kits.entries()) {
    for (let seed = 1; seed <= 12; seed++) {
      const b = createBattle({
        seedNumber: seed * 101 + k, origin: O, player: you({ health: 60, maxHealth: 60, cards: deck, weapon: ['hatchet', 'spear', 'emberblade', 'shortSword'][k], pouch: [{ id: 'throwingAxe', charges: 2 }] }),
        enemies: [enemy('skeleton', 1, big('skeleton')), enemy('wolf', 2)], rules: rulesWith(rules),
      });
      let pick = hashInts(seed, k);
      for (let i = 0; i < 120 && !b.outcome(); i++) {
        const hand = b.handCards();
        const opts = b.options().flatMap((o) => (o.type === 'card' && hand[o.index].kindle ? [o, { ...o, kindle: false }] : [o])).filter((o) => o.type !== 'flee');
        pick = hashInts(pick, i);
        const a = opts[pick % opts.length];
        const r = b.act(a);
        assert.ok(r.ok, `${JSON.stringify(a)}: ${r.reason}`);
        acted += 1;
        const p = b.player();
        const t = b.turnState();
        assert.ok(p.energy >= 0 && p.glow >= 0 && p.glow <= GLOW_MAX, 'energy and Glow in range');
        assert.ok(p.played <= t.limit, 'no more cards counted than the turn allows');
        const bar = [p.attacked, p.guarded, p.skilled].filter(Boolean).length;
        assert.ok(bar <= 1 || (rules.bothHands && !p.skilled && bar === 2), 'the bar: one action, or Attack and Guard with Twin-wick');
        if (p.free) assert.ok(p.guarded && rules.guardFree, 'a link only after its bar action');
        if (p.edge) assert.ok(p.attacked && rules.attackEdge);
        if (p.brace) assert.ok(p.skilled && rules.skillBrace);
        if (p.wick) assert.ok(p.skilled && rules.skillWick);
        if (p.parry) assert.ok(p.guarded && rules.guardParry);
        if (p.spare) assert.ok(p.guarded && rules.guardSpare);
        if (i % 9 === 0) {
          const back = restoreBattle(JSON.parse(JSON.stringify(b.serialize())), b.seedNumber);
          assert.ok(back.ok, back.error);
          assert.deepEqual(back.battle.serialize(), b.serialize());
        }
      }
    }
  }
  assert.ok(acted > 800, `${acted} actions`);
});
