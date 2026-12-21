/**
 * The keepers of the stair's seals (data/enemies.js `keeper`,
 * systems/keepers.js): three lesser wardens, each in a fallen keep, two of
 * which must fall before the Stair-warden can be fought. Each has a very
 * large pool of health and one kind of harm that goes through it quickly.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexDistance, hexNeighbors } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { keeperSites, keeperTypes, rollEliteGear } from '../src/world/enemyPlacement.js';
import { COUNTRIES } from '../src/data/countries.js';
import { ENEMY_TYPES, KEEPER_IDS, TRAITS, ownNumbers, validateEnemyType } from '../src/data/enemies.js';
import { KEEPERS } from '../src/data/expeditionTuning.js';
import { EVENTS, validateEvent } from '../src/data/events.js';
import { itemDef } from '../src/data/items.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { createBattle, NO_RULES } from '../src/systems/battle.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { enemyAttackOf, enemyMaxHealth, eliteOf } from '../src/systems/bands.js';
import { keepersOf, openedBy, sealsOf, spareSealBroken, wardenHealth, keepsHeld, isKeeper, unsealedKeeper } from '../src/systems/keepers.js';
import { poiState } from '../src/systems/pois.js';
import { gainRelic } from '../src/systems/relics.js';
import { sceneEvent } from '../src/systems/sites.js';
import { optionsOf, eventContextOf, missingFor } from '../src/systems/events.js';
import { questsDone } from '../src/systems/quests.js';
import { threatScore } from '../src/systems/threat.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import * as battleText from '../src/ui/battleText.js';
import * as poiText from '../src/ui/poiText.js';
import { hallReading } from '../src/ui/keeperHall.js';
import { momentOf } from '../src/ui/worldFx.js';
import { siteModel } from '../src/render/figurePlace.js';
import { describeNeeds, optionNature } from '../src/ui/eventText.js';
import { describeEvent } from '../src/ui/clockText.js';
import { winBattle, fleeBattle, battleAct } from './helpers/battle.js';
import { fillDebugPouch } from '../src/systems/pouch.js';

const BIG = 85;
const big = createWorld('everwake', BIG);
const small = createWorld('shore-42', 36);

const O = hex(3, 3);
const you = (over = {}) => ({ health: 300, maxHealth: 300, attack: 6, defense: 1, focus: 3, cards: {}, pack: {}, ...over });
const fight = (type, { player = {}, rules = NO_RULES } = {}) => createBattle({
  seedNumber: 77, origin: O, player: you(player), rules,
  enemies: [{ id: 1, type, home: hex(5, 3), maxHealth: ENEMY_TYPES[type].health, health: ENEMY_TYPES[type].health, attack: ENEMY_TYPES[type].attack }],
});
const foe = (b) => b.enemies()[0];
const end = (b) => b.act({ type: 'endTurn' });
/** Play the first card `id` in hand on the enemy (the hand is `cards`, so it is there). */
const play = (b, id) => {
  const index = b.handCards().findIndex((c) => c.id === id);
  assert.ok(index >= 0, `${id} is in hand`);
  const r = b.act({ type: 'card', index, target: 1 });
  assert.ok(r.ok, r.reason);
  return r;
};

// ---------------------------------------------------------------- data

test('there are three keepers, each valid, with numbers of its own, a trait that names its weakness and a clock', () => {
  assert.deepEqual([...KEEPER_IDS], ['stoneKeeper', 'thornKeeper', 'ironKeeper'], 'in the order of their keeps, outward');
  for (const id of KEEPER_IDS) {
    const d = ENEMY_TYPES[id];
    assert.deepEqual(validateEnemyType(d, SIGHT_RADIUS), [], id);
    assert.ok(d.keeper && !d.guardian && !d.hunter && ownNumbers(id) && isKeeper(id));
    assert.deepEqual(d.habitat, {}, 'never roams');
    assert.ok(d.health >= 2 * ENEMY_TYPES.bear.health, `${id}: a very large pool of health`);
    assert.ok(d.health < ENEMY_TYPES.stairWarden.health + 40, `${id}: not far past the warden`);
    assert.ok(Object.hasOwn(TRAITS, d.trait.id));
    // Each grows stronger every time its pattern comes round: a slow fight is a lost one.
    assert.equal(d.pattern.filter((s) => s.rage > 0).length, 1, `${id}: one step of its pattern is its clock`);
    assert.match(d.behaviour, new RegExp(d.trait.name));
  }
  assert.deepEqual(KEEPER_IDS.map((id) => ENEMY_TYPES[id].trait.id), ['standingStone', 'regrowth', 'emptyMail']);
  // A keeper must have a trait and no habitat, and can't be a guardian too.
  assert.ok(validateEnemyType({ ...ENEMY_TYPES.stoneKeeper, trait: undefined }).some((p) => /a keeper/.test(p)));
  assert.ok(validateEnemyType({ ...ENEMY_TYPES.stoneKeeper, guardian: true }).some((p) => /a keeper/.test(p)));
  assert.ok(validateEnemyType({ ...ENEMY_TYPES.stoneKeeper, keeper: 1 }).some((p) => /keeper must be true/.test(p)));
  // A trait with no number (empty mail) is well formed; one that needs a number and has none is not.
  assert.ok(validateEnemyType({ ...ENEMY_TYPES.thornKeeper, trait: { id: 'regrowth', name: 'x', about: 'y' } }).some((p) => p.includes('trait')));
  assert.ok(!ownNumbers('wolf') && ownNumbers('stairWarden') && !isKeeper('stairWarden'));
  assert.ok(KEEPERS.needed >= 1 && KEEPERS.needed < KEEPER_IDS.length, 'one seal is to spare');
  assert.ok(KEEPERS.wardenHurt > 0 && KEEPERS.wardenHurt < 0.5);
});

// ---------------------------------------------------------------- placement

test('the world holds three keeps: great ruins, one in each Mid Wilds country where it has one, each held by the seed\'s keeper', () => {
  const MIDS = COUNTRIES.filter((c) => c.tier === 'mid').map((c) => c.id);
  const firsts = new Set();
  for (const seed of ['everwake', 'shore-42', 'a', 'b', 'c']) {
    const w = seed === 'everwake' ? big : createWorld(seed, BIG);
    const keeps = keeperSites(w.seedNumber, w);
    assert.equal(keeps.length, 3, `${seed}: three keeps`);
    for (const p of keeps) {
      assert.ok(p.great && p.type === 'ruins', 'a fallen keep is a great ruin');
      assert.ok(hexDistance(p, w.sanctuary) >= KEEPERS.from);
    }
    // Every Mid Wilds country that has a great ruin far enough out holds a keep, and the first keep is one of them.
    const far = (p) => p.great && p.type === 'ruins' && hexDistance(p, w.sanctuary) >= KEEPERS.from;
    const countries = keeps.map((p) => w.countryAt(p));
    for (const id of MIDS) if (w.pois.some((p) => far(p) && w.countryAt(p) === id)) assert.ok(countries.includes(id), `${seed}: a keep in ${id}`);
    assert.ok(MIDS.includes(countries[0]), `${seed}: the first keep is in the Mid Wilds`);
    firsts.add(keeperTypes(w.seedNumber)[0]);
    // The seed still reserves each keeper's old spawn for save compatibility.
    const held = w.enemySpawns.filter((e) => ENEMY_TYPES[e.type].keeper);
    assert.deepEqual(held.map((e) => e.type).sort(), [...KEEPER_IDS].sort());
    assert.deepEqual([...keeperTypes(w.seedNumber)].sort(), [...KEEPER_IDS].sort());
    keeps.forEach((p, i) => {
      const guards = w.enemySpawns.filter((e) => e.site && e.site.q === p.q && e.site.r === p.r);
      assert.deepEqual(guards.map((e) => e.type), [keeperTypes(w.seedNumber)[i]]);
      assert.equal(hexDistance(guards[0], p), 1);
    });
    assert.deepEqual(keeperSites(w.seedNumber, w), keeps, 'the same every time');
  }
  assert.ok(firsts.size > 1, 'which keeper is first is the seed\'s');
  // A small map holds fewer, and a map with no pass none.
  assert.ok(small.enemySpawns.filter((e) => ENEMY_TYPES[e.type].keeper).length >= 1);
  const tiny = createWorld('everwake', 16);
  assert.equal(tiny.pass, null);
  assert.ok(!tiny.enemySpawns.some((e) => ENEMY_TYPES[e.type].keeper));
});

test('a keeper keeps its own numbers: no distance tier, no guard’s share, never an elite, and it leaves a champion’s piece', () => {
  const game = createGame(big);
  const keepers = keepersOf(game);
  assert.equal(keepers.length, 3);
  for (const e of keepers) {
    const d = ENEMY_TYPES[e.type];
    assert.equal(e.maxHealth, d.health);
    assert.equal(enemyMaxHealth(big, e), d.health);
    assert.equal(enemyAttackOf(game, e), d.attack, 'quiet: its own attack');
    assert.equal(eliteOf(big, e), null);
    assert.ok(!e.elite);
    const gear = itemDef(rollEliteGear(big.seedNumber, e));
    assert.ok(gear, 'it leaves a piece of gear');
  }
  assert.equal(rollEliteGear(big.seedNumber, { type: 'wolf', home: hex(2, 2) }), null, 'a plain beast leaves none');
  // The Wake's band gives it what it gives every enemy, from Surging.
  game.expedition.wake = 80;
  assert.ok(enemyAttackOf(game, keepers[0]) > ENEMY_TYPES[keepers[0].type].attack);
});

// ---------------------------------------------------------------- the three weaknesses

test('the Stone Keeper: Bleed and Burn don’t take hold, a spell does half, and a heavy strike does half as much again', () => {
  const d = ENEMY_TYPES.stoneKeeper;
  // Bleed and Burn are refused, and said.
  let b = fight('stoneKeeper', { player: { cards: { rend: 2, kindle: 2 } } });
  let r = play(b, 'rend');
  assert.ok(r.events.some((e) => e.type === 'battleResisted' && e.status === 'bleed'));
  assert.equal(battleText.describeBattleEvent(r.events.find((e) => e.type === 'battleResisted')), 'The stone-keeper has nothing to bleed');
  r = play(b, 'kindle');
  assert.ok(r.events.some((e) => e.type === 'battleResisted' && e.status === 'burn'));
  assert.deepEqual([foe(b).bleed, foe(b).burn], [0, 0]);
  // A spell does half, rounded up, and the terms behind the number add up. (It is off balance on its first turn: +open.)
  const open = d.pattern[0].open;
  b = fight('stoneKeeper', { player: { cards: { spark: 4 } } });
  const spark = 4 + 3; // the card's power and your Focus
  r = play(b, 'spark');
  const hit = r.events.find((e) => e.type === 'battleStrike');
  assert.equal(hit.damage, Math.ceil(spark / 2) + open);
  assert.equal(hit.dulled, Math.floor(spark / 2));
  assert.equal(hit.sum.each * hit.sum.hits + (hit.sum.open ?? 0) - hit.sum.blocked, hit.damage);
  assert.match(battleText.describeBattleEvent(hit), /stone: 3 less a hit/);
  // A single strike of `from` or more does half as much again; a lighter one does not; a spell never does.
  b = fight('stoneKeeper', { player: { attack: 6, cards: { overhead: 2, slash: 2 } } });
  const heavy = 6 + 6 - d.defense + open; // Overhead: +6 attack, less its armour, and off balance
  assert.ok(heavy >= d.trait.from);
  r = play(b, 'overhead');
  assert.equal(r.events.find((e) => e.type === 'battleStrike').damage, heavy + Math.floor(heavy / 2));
  assert.ok(r.events.find((e) => e.type === 'battleStrike').shattered);
  b = fight('stoneKeeper', { player: { attack: 3, cards: { slash: 4 } } });
  r = play(b, 'slash');
  assert.ok(!r.events.find((e) => e.type === 'battleStrike').shattered, 'a light blow breaks nothing');
  b = fight('stoneKeeper', { player: { focus: 20, cards: { hollowLight: 2 } } });
  r = play(b, 'hollowLight');
  assert.ok(!r.events.find((e) => e.type === 'battleStrike').shattered, 'a spell breaks nothing, however heavy');
});

test('the Thorn Keeper grows back health each turn, unless it is bleeding as its turn begins', () => {
  const d = ENEMY_TYPES.thornKeeper;
  // Hurt and not bleeding: it grows back its heal, and never past its maximum.
  let b = fight('thornKeeper', { player: { cards: { slash: 4 } } });
  play(b, 'slash');
  play(b, 'slash');
  const hurt = d.health - foe(b).health;
  assert.ok(hurt > d.trait.heal);
  let r = end(b);
  const grew = r.events.find((e) => e.type === 'battleRegrow');
  assert.equal(grew.heal, d.trait.heal);
  assert.equal(foe(b).health, d.health - hurt + d.trait.heal);
  assert.equal(battleText.describeBattleEvent(grew), `The thorn-keeper grows back ${d.trait.heal} · ${foe(b).health}/${d.health}`);
  // Unhurt, there is nothing to grow back.
  b = fight('thornKeeper');
  assert.ok(!end(b).events.some((e) => e.type === 'battleRegrow'));
  // Bleeding as its turn begins, it grows nothing back, for as long as the Bleed lasts.
  b = fight('thornKeeper', { player: { cards: { rend: 4 } } });
  play(b, 'rend');
  assert.ok(foe(b).bleed > 0);
  r = end(b);
  assert.ok(r.events.some((e) => e.type === 'battleBleed') && !r.events.some((e) => e.type === 'battleRegrow'));
  // Burn is not Bleed: it burns, and grows back all the same.
  b = fight('thornKeeper', { player: { cards: { kindle: 4, slash: 2 } } });
  play(b, 'kindle');
  r = end(b);
  assert.ok(r.events.some((e) => e.type === 'battleBurn') && r.events.some((e) => e.type === 'battleRegrow'));
});

test('the Iron Keeper can’t be made to bleed and its mail turns blades; spells and Burn go through', () => {
  const d = ENEMY_TYPES.ironKeeper;
  assert.ok(d.defense >= 3, 'its armour is what turns a blade');
  let b = fight('ironKeeper', { player: { cards: { rend: 2, kindle: 2 } } });
  let r = play(b, 'rend');
  assert.ok(r.events.some((e) => e.type === 'battleResisted' && e.status === 'bleed'));
  assert.equal(foe(b).bleed, 0);
  r = play(b, 'kindle');
  assert.ok(foe(b).burn > 0, 'it burns');
  // A strike loses its armour; a spell of the same power does not.
  b = fight('ironKeeper', { player: { attack: 7, focus: 3, cards: { spark: 2 } } });
  const blade = b.previewOn({ type: 'attack', target: 1 }, 1);
  assert.equal(blade.damage, 7 - d.defense);
  r = play(b, 'spark');
  assert.equal(r.events.find((e) => e.type === 'battleStrike').damage, 4 + 3);
  // Its stance answers a strike and not a spell.
  assert.equal(foe(b).intent.kind, 'counter');
  assert.ok(!r.events.some((e) => e.type === 'battleEnemyAttack'), 'the spell was not answered');
});

test('no keeper can be put to sleep, and each grows stronger every time its pattern comes round', () => {
  for (const id of KEEPER_IDS) {
    const d = ENEMY_TYPES[id];
    let b = fight(id, { player: { cards: { stillingSign: 4 } } });
    const r = play(b, 'stillingSign');
    assert.ok(r.events.some((e) => e.type === 'battleResisted' && e.status === 'lulled'), `${id} will not sleep`);
    // One round of its pattern: its attack has grown by its clock's rage.
    b = fight(id, { player: { health: 900, maxHealth: 900 } });
    const clock = d.pattern.find((s) => s.rage > 0);
    for (let i = 0; i < d.pattern.length; i++) end(b);
    assert.equal(foe(b).rage, clock.rage, `${id}: +${clock.rage} attack a round`);
    for (let i = 0; i < d.pattern.length; i++) end(b);
    assert.equal(foe(b).rage, 2 * clock.rage);
  }
  // The step says what it will do.
  const b = fight('stoneKeeper');
  assert.match(battleText.describeIntent(b, foe(b)), /\+2 attack for the rest of the fight/);
});

test('a keeper reads as a harder fight than its plain numbers: the estimate counts its clock and its regrowth', () => {
  const plain = { health: 36, attack: 7, defense: 2, techniques: 6 };
  for (const id of KEEPER_IDS) {
    const d = ENEMY_TYPES[id];
    const score = threatScore(plain, { type: id, health: d.health, maxHealth: d.health, attack: d.attack });
    assert.ok(score > 0.4, `${id}: never an easy fight (${score})`);
  }
});

// ---------------------------------------------------------------- the seals

const turnsOf = () => createTurnSystem({ reactions: createCombatReactions() });
const roundTrip = (game, radius) => restoreGame(JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' }))), { radius });

/** Stand the player beside keeper `k`'s keep, in sight of it. */
function standBy(game, k) {
  const w = game.world;
  const stand = hexNeighbors(k.site).find((h) => w.has(h) && w.isWalkable(h) && !game.enemies.at(h) && !w.poiAt(h) && !['shallowWater', 'deepWater'].includes(w.tileAt(h).terrain));
  assert.ok(stand, 'room beside the keep');
  game.player.position = { ...stand };
  game.memory.observe(stand, 4);
}

test('the keeps are known from the first day: pinned on the map, said in the log, and named for their keepers', () => {
  const game = createGame(big);
  const keepers = keepersOf(game);
  assert.deepEqual(sealsOf(game), { won: 0, of: 3, needed: KEEPERS.needed });
  assert.equal(keepsHeld(game).length, 3);
  for (const k of keepers) {
    assert.ok(game.memory.isSighted(k.site) && !game.memory.isKnown(k.site));
    const told = game.log.find((e) => e.type === 'discovered' && e.keep === k.type);
    assert.ok(told && told.known && told.sighted);
    assert.match(describeEvent(told), new RegExp(`^One of the stair’s seals is kept at .+ \\(ruins\\) · \\d+ hexes .+ · Held by the ${ENEMY_TYPES[k.type].name}`));
    assert.match(poiText.journalText(game.journal.entries.find((e) => e.type === 'discovered' && e.keep === k.type) ?? told), new RegExp(`where the ${ENEMY_TYPES[k.type].name} keeps one of the stair’s seals$`));
    const s = poiState(game, k.site);
    assert.equal(s.keeper, k.type);
    assert.equal(poiText.sealText(s), `the ${ENEMY_TYPES[k.type].name} holds one of the stair’s seals here`);
    assert.match(poiText.describePoi(s), /holds one of the stair’s seals here/);
  }
  // The save keeps the pins.
  const back = roundTrip(game, BIG);
  assert.ok(back.ok, back.error);
  for (const k of keepers) assert.ok(back.game.memory.isSighted(k.site));
});

test('a keeper holds only the room, including across an expedition reset and a save with an occupied exterior hex', () => {
  const game = createGame(big);
  const [keeper] = keepersOf(game);
  const { home, site } = keeper;
  assert.equal(game.enemies.at(home), null);
  game.enemies.reset();
  assert.equal(game.enemies.at(home), null);
  assert.deepEqual(game.enemies.holding(site), [keeper]);
  // Someone else may now stand on that old spawn. It stays occupied even when the keeper falls.
  const wolf = game.enemies.add('wolf', home, undefined, { transient: true });
  const back = roundTrip(game, BIG);
  assert.ok(back.ok, back.error);
  const { enemies } = back.game;
  assert.equal(enemies.at(home).id, wolf.id);
  assert.equal(enemies.holding(site)[0].id, keeper.id);
  enemies.kill(enemies.holding(site)[0]);
  assert.equal(enemies.at(home).id, wolf.id);
  assert.deepEqual(enemies.holding(site), []);
});

test('the door, its safe reading and the cleared ruin have distinct actions', () => {
  const game = createGame(big);
  for (const k of keepersOf(game)) {
    const { site } = k;
    game.memory.reveal(site, 0);
    const before = poiState(game, site);
    assert.equal(before.guard.id, k.id, 'seeing the door suffices to read its threat');
    assert.equal(siteModel(before).key, `gate:${before.hall}:sealed`);
    assert.equal(poiText.interactButton({ ...before, direction: null }).text, 'Approach gate');
    const gate = hallReading(before, false);
    const hall = hallReading(before, true);
    assert.equal(gate.action, 'Enter the hall');
    assert.notEqual(gate.title, hall.title);
    assert.equal(hall.action, 'Fight the ' + ENEMY_TYPES[k.type].name);
    assert.match(hall.clue, /Bleed|Burn/);
    assert.equal(game.battle, null);
    game.enemies.kill(k);
    const after = poiState(game, site);
    assert.equal(after.keeper, undefined);
    assert.equal(after.guard, undefined);
    assert.equal(siteModel(after).key, `gate:${before.hall}:open`);
    assert.match(poiText.describePoi(after), /seal broken · ruins unexplored/);
    assert.equal(after.left, before.left);
    assert.equal(poiText.interactButton({ ...after, direction: null }).text, 'Enter ruins');
  }
});

test('the gate follows the actual seals in any order, with a safe watch before descent', () => {
  const game = createGame(big);
  const pass = () => poiState(game, big.pass.at);
  const options = () => optionsOf(EVENTS.byId.stairWarden, eventContextOf(game));
  const read = inside => hallReading(pass(), inside, { health: wardenHealth(game, 220), available: options()[0].available });
  assert.equal(siteModel(pass()).key, 'gate:stair:sealed');
  assert.equal(read(false).action, 'Watch the Warden');
  assert.ok(!read(false).locked && read(true).locked);
  for (const [type, key, locked] of [
    ['ironKeeper', 'sealed:iron', true], ['stoneKeeper', 'ajar:stone:iron', false], ['thornKeeper', 'ajar:stone:thorn:iron', false],
  ]) {
    game.enemies.kill(keepersOf(game).find(k => k.type === type));
    assert.equal(siteModel(pass()).key, 'gate:stair:' + key);
    assert.equal(read(true).locked, locked);
    assert.equal(read(true).action, 'Go down the stair');
    assert.match(read(true).foe, type === 'thornKeeper' ? /176 HP/ : /220 HP/);
  }
});

test('the stair is sealed: going down it asks for two of the three keepers fallen, and looking at it asks for nothing', () => {
  const held = EVENTS.byId.stairWarden;
  assert.deepEqual(validateEvent(held), []);
  assert.deepEqual(held.options[0].requires, { seals: KEEPERS.needed });
  assert.ok(held.options.slice(1).every((o) => !o.requires), 'watching and turning back are always open');
  assert.ok(validateEvent({ ...held, options: [{ ...held.options[0], requires: { seals: 0 } }, ...held.options.slice(1)] }).length);
  const game = createGame(big);
  const keepers = keepersOf(game);
  const down = () => optionsOf(held, eventContextOf(game))[0];
  assert.equal(down().available, false);
  assert.deepEqual(down().missing, [{ kind: 'seals', need: 2, have: 0, of: 3 }]);
  assert.equal(describeNeeds(down().missing), 'Needs 2 of the stair’s 3 seals broken (none is): beat the keepers of the fallen keeps');
  assert.equal(optionNature(held.options[0], false), 'locked');
  game.enemies.kill(keepers[0]);
  assert.equal(describeNeeds(down().missing), 'Needs 2 of the stair’s 3 seals broken (1 is): beat the keepers of the fallen keeps');
  game.enemies.kill(keepers[1]);
  assert.equal(down().available, true);
  assert.equal(optionNature(held.options[0], true), 'fight', 'with the seals broken it is a fight, not a thing asked for');
  assert.deepEqual(sealsOf(game), { won: 2, of: 3, needed: 2 });
  // A world with fewer keepers asks for all it has; one with none asks for nothing.
  assert.deepEqual(missingFor(held.options[0], { ...eventContextOf(game), seals: { won: 0, of: 1 } }), [{ kind: 'seals', need: 1, have: 0, of: 1 }]);
  assert.deepEqual(missingFor(held.options[0], { ...eventContextOf(game), seals: { won: 0, of: 0 } }), []);
  assert.deepEqual(missingFor(held.options[0], { items: {}, health: 1, wake: 0, tools: [], relics: [], knowledge: [] }), [], 'a context with no word of the seals asks for nothing');
});

test('at the stair with the seals whole, the way down is refused; with two broken the warden is fought whole', () => {
  const game = createGame(big);
  const turns = turnsOf();
  const at = big.pass.at;
  game.player.position = { ...big.pass.foot };
  game.memory.observe(game.player.position, 4);
  assert.ok(turns.perform(game, { type: 'interact', at }).ok);
  assert.equal(sceneEvent(game).id, 'stairWarden');
  assert.match(sceneEvent(game).text, /Three marks run across its crown/);
  const refused = turns.perform(game, { type: 'eventChoose', option: 0 });
  assert.equal(refused.ok, false);
  assert.equal(refused.reason, 'unmet');
  // Watching it is still free.
  assert.ok(turns.perform(game, { type: 'eventChoose', option: 1 }).ok);
  // Two seals broken: the fight starts, and the warden is whole.
  const keepers = keepersOf(game);
  game.enemies.kill(keepers[0]);
  game.enemies.kill(keepers[1]);
  assert.ok(!spareSealBroken(game));
  assert.ok(turns.perform(game, { type: 'interact', at }).ok);
  const started = turns.perform(game, { type: 'eventChoose', option: 0 });
  assert.ok(started.ok, started.reason);
  assert.ok(started.events.some((e) => e.type === 'battleStarted'));
  assert.ok(!started.events.some((e) => e.type === 'guardianFailing'));
  assert.equal(game.battle.enemies()[0].health, ENEMY_TYPES.stairWarden.health);
  fleeBattle(turns, game);
  // The third broken too: it comes to the fight already failing, and the fight says so.
  game.enemies.kill(keepers[2]);
  assert.ok(spareSealBroken(game));
  const W = ENEMY_TYPES.stairWarden.health;
  const short = W - Math.round(W * KEEPERS.wardenHurt);
  assert.equal(wardenHealth(game, W), short);
  assert.ok(turns.perform(game, { type: 'interact', at }).ok);
  const again = turns.perform(game, { type: 'eventChoose', option: 0 });
  const failing = again.events.find((e) => e.type === 'guardianFailing');
  assert.deepEqual({ enemy: failing.enemy, health: failing.health, maxHealth: failing.maxHealth }, { enemy: 'stairWarden', health: short, maxHealth: W });
  assert.equal(describeEvent(failing), `Every seal is broken: the Stair-warden comes to the fight already failing (${short} of ${W} health)`);
  const inFight = game.battle.enemies()[0];
  assert.deepEqual([inFight.health, inFight.maxHealth], [short, W]);
  const saved = roundTrip(game, BIG);
  assert.ok(saved.ok, saved.error);
});

test('a world with only as many keepers as are needed has no seal to spare: its warden is whole', () => {
  const game = createGame(small);
  const keepers = keepersOf(game);
  assert.equal(keepers.length, 2);
  assert.deepEqual(sealsOf(game), { won: 0, of: 2, needed: 2 });
  for (const k of keepers) game.enemies.kill(k);
  assert.ok(!spareSealBroken(game));
  assert.equal(wardenHealth(game, 170), 170);
});

test('beating a keeper breaks its seal for good: an epic technique, a mastery, its gear, the count, and the quest at two', () => {
  const game = createGame(big);
  const turns = turnsOf();
  const first = unsealedKeeper(game);
  const second = keepersOf(game).find((k) => k !== first);
  standBy(game, first);
  const s = poiState(game, first.site);
  assert.equal(s.guard.type, first.type);
  assert.match(poiText.guardText(s), new RegExp(`^held by the ${ENEMY_TYPES[first.type].name}, keeper of one of the stair’s seals \\(`));
  // Using the keep starts the fight with its keeper, on its own numbers.
  const r = turns.perform(game, { type: 'interact', at: first.site });
  assert.ok(r.ok, r.reason);
  assert.ok(r.events.some((e) => e.type === 'guardChallenged' && e.enemy === first.type));
  const inFight = game.battle.enemies()[0];
  assert.deepEqual([inFight.type, inFight.maxHealth, inFight.attack, inFight.affixes], [first.type, ENEMY_TYPES[first.type].health, ENEMY_TYPES[first.type].attack, []]);
  const mid = roundTrip(game, BIG);
  assert.ok(mid.ok, mid.error);
  const won = winBattle(turns, game, { spoils: 'leave' });
  const fell = won.events.find((e) => e.type === 'enemyDefeated');
  assert.ok(fell.keeper && fell.guard && !fell.guardian);
  assert.deepEqual(fell.at, first.site);
  const seal = won.events.find((e) => e.type === 'sealBroken');
  // (The first seal opens the rest of the Mid Wilds: tests/sealedGround.test.js.)
  assert.ok(seal.opened.length > 0);
  assert.deepEqual(seal, { type: 'sealBroken', enemy: first.type, at: { q: first.site.q, r: first.site.r }, won: 1, of: 3, needed: 2, opened: openedBy(big, 1) });
  assert.equal(describeEvent(seal), `The ${ENEMY_TYPES[first.type].name} has fallen, and its seal is broken: 1 of 3. One more and the cliff stair can be gone down.${poiText.unsealedText(seal.opened)}`);
  assert.match(describeEvent(seal), /The seals no longer hold the /);
  assert.equal(won.events.find((e) => e.type === 'spoilsOffered').reward, KEEPERS.reward);
  assert.ok(!questsDone(game).includes('seals'), 'one seal is not the quest');
  assert.ok(won.events.some((e) => e.type === 'questDone' && e.quest === 'keeper'));
  assert.deepEqual(sealsOf(game), { won: 1, of: 3, needed: 2 });
  assert.equal(poiState(game, first.site).keeper, undefined, 'the keep is nobody’s now');
  assert.equal(keepsHeld(game).length, 2);
  // It stays fallen: through a save, and into the next expedition.
  const back = roundTrip(game, BIG);
  assert.ok(back.ok, back.error);
  assert.deepEqual(sealsOf(back.game), { won: 1, of: 3, needed: 2 });
  // The second: the stair can be gone down, and the quest is done.
  while (game.scene) assert.ok(turns.perform(game, { type: 'eventPick', choice: null }).ok);
  standBy(game, second);
  assert.ok(turns.perform(game, { type: 'interact', at: second.site }).ok);
  const two = winBattle(turns, game, { spoils: 'leave' });
  const seal2 = two.events.find((e) => e.type === 'sealBroken');
  assert.deepEqual([seal2.won, seal2.of, seal2.needed], [2, 3, 2]);
  assert.match(describeEvent(seal2), /2 of 3\. The cliff stair can be gone down now\. The last keeper still stands: beat it and the Stair-warden is weaker\. The seals no longer hold the /);
  assert.ok(two.events.some((e) => e.type === 'questDone' && e.quest === 'seals'));
  assert.ok(questsDone(game).includes('seals'));
});

test('each broken seal adds one starting Rage to the next keeper, including after a reload', () => {
  let baseline;
  for (const broken of [0, 1, 2]) {
    const game = createGame(big);
    const keeper = keepersOf(game).find((k) => k.type === 'thornKeeper');
    for (const other of keepersOf(game).filter((k) => k !== keeper).slice(0, broken)) game.enemies.kill(other);
    standBy(game, keeper);
    const site = poiState(game, keeper.site);
    assert.equal(site.startingRage, broken);
    assert.equal(hallReading(site, true).foe.includes(`+${broken} Rage`), broken > 0);
    assert.ok(turnsOf().perform(game, { type: 'interact', at: keeper.site }).ok);
    const hit = game.battle.previewIntent(keeper.id).each;
    baseline ??= hit;
    assert.equal(hit, baseline + broken);
    assert.equal(game.battle.enemies()[0].rage, broken);
    const back = roundTrip(game, BIG);
    assert.ok(back.ok, back.error);
    assert.equal(back.game.battle.previewIntent(keeper.id).each, hit);
  }
});

test('leaving a keeper, by Flee or a Smoke Bomb, leaves it at its keep, holding its seal and whole again', () => {
  for (const way of ['flee', 'smokeBomb']) {
    const game = createGame(big);
    const turns = turnsOf();
    const k = keepersOf(game).find((e) => e.type === 'stoneKeeper');
    standBy(game, k);
    fillDebugPouch(game, ['smokeBomb']);
    assert.ok(turns.perform(game, { type: 'interact', at: k.site }).ok);
    assert.ok(turns.perform(game, { type: 'battleBasic', kind: 'attack', target: k.id }).ok);
    assert.ok(game.battle.enemies()[0].health < k.maxHealth, `${way}: hurt in the fight`);
    const left = way === 'flee' ? fleeBattle(turns, game) : battleAct(turns, game, { type: 'pouch', index: 0 });
    assert.ok(left.ok, left.reason);
    assert.equal(left.events.find((e) => e.type === 'battleEnded').outcome, 'fled', way);
    assert.ok(!left.events.some((e) => e.type === 'sealBroken'));
    assert.equal(k.health, k.maxHealth, way);
    assert.deepEqual(sealsOf(game), { won: 0, of: 3, needed: 2 });
    assert.equal(poiState(game, k.site).keeper, k.type);
    // Back through its door, after a reload: the fight starts from the top.
    const back = roundTrip(game, BIG);
    assert.ok(back.ok, back.error);
    assert.ok(turns.perform(back.game, { type: 'interact', at: k.site }).ok);
    const again = back.game.battle.enemies()[0];
    assert.deepEqual([again.id, again.health], [k.id, k.maxHealth], way);
  }
});

test('a Hollow Coin brings a second keeper to the fight, but neither emerges on the map after flight', () => {
  const game = createGame(big);
  const turns = turnsOf();
  const [k, fallen] = keepersOf(game);
  game.enemies.kill(fallen);
  standBy(game, k);
  gainRelic(game, 'hollowCoin');
  assert.ok(turns.perform(game, { type: 'interact', at: k.site }).ok);
  const echo = game.enemies.list.find(e => e.transient && e.type === k.type);
  assert.ok(echo && game.battle.enemies().some(e => e.id === echo.id));
  assert.equal(game.battle.enemies().find(e => e.id === echo.id).rage, 0);
  assert.equal(game.battle.enemies().find(e => e.id === k.id).rage, 1);
  const back = roundTrip(game, BIG);
  assert.ok(back.ok, back.error);
  fleeBattle(turns, back.game);
  assert.equal(back.game.enemies.at(echo.position), null);
  assert.equal(back.game.enemies.at(k.home), null);
  assert.deepEqual(back.game.enemies.holding(k.site).map(e => e.id), [k.id]);
  assert.deepEqual(sealsOf(back.game), { won: 1, of: 3, needed: 2 });
});

test('the words for a seal broken follow the count', () => {
  const notice = (won) => momentOf([{ type: 'sealBroken', won, of: 3, needed: 2 }]);
  assert.match(notice(1).line, /remaining keepers deal 1 extra damage/);
  assert.match(notice(2).line, /last keeper deals 2 extra damage/);
  assert.equal(notice(3).line, undefined);
  const said = (won, of, needed) => poiText.describeSealBroken({ enemy: 'ironKeeper', won, of, needed });
  assert.match(said(1, 3, 2), /1 of 3\. One more and the cliff stair can be gone down\.$/);
  assert.match(said(1, 3, 3), /1 of 3\. 2 more and the cliff stair can be gone down\.$/);
  assert.match(said(3, 3, 2), /3 of 3\. Every seal is broken: the Stair-warden will come to the fight already failing\.$/);
  assert.match(said(2, 2, 2), /2 of 2\. The cliff stair can be gone down now\.$/);
});
