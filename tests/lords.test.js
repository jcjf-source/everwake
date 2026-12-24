import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/world/world.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createCombatReactions, startBattle, endBattle } from '../src/systems/battleFlow.js';
import { hexDistance, hexNeighbors } from '../src/world/hex.js';
import { COUNTRIES, COUNTRY_IDS, countryDef, countryOfLord } from '../src/data/countries.js';
import { ENEMY_TYPES, LORD_IDS } from '../src/data/enemies.js';
import { TROPHIES, CALM, LORD_INSIGHT, heldTrophies, trophyEffects, trophyStats } from '../src/data/trophies.js';
import { NO_EFFECTS, effectsOf } from '../src/data/upgrades.js';
import { calmOf, claimTrophy, enterCountry, lairOf, lordsProblem } from '../src/systems/lords.js';
import { sightLair } from '../src/systems/pois.js';
import { siteGuards } from '../src/systems/enemies.js';
import { capOf } from '../src/systems/inventory.js';
import { isRelicOpen } from '../src/systems/ledger.js';
import { gainRelic, relicList } from '../src/systems/relics.js';
import { sceneEvent } from '../src/systems/sites.js';
import { winBattle } from './helpers/battle.js';
import { playerStats } from '../src/systems/combat.js';
import { stepContext, stepWake } from '../src/systems/wake.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import { huntLog, describeHuntEvent } from '../src/ui/huntText.js';
import { spoilsOf, trophyRows, wolfStonesOutcome } from '../src/ui/spoils.js';
import { interactButton } from '../src/ui/poiText.js';
import { momentOf } from '../src/ui/worldFx.js';
import { countryNames } from '../src/ui/bearings.js';

const world = createWorld('everwake', 85);
const opts = { radius: 85, makeWorld: () => world };
const reload = (game) => restoreGame(JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' }))), opts);
/** Where a wanderer can stand beside `site`. */
const beside = (game, site) => hexNeighbors(site).find((h) => world.isWalkable(h) && !game.enemies.at(h) && !world.poiAt(h));
/** An inland hex of country `id` whose neighbours are all of it, open ground, with nobody by. */
const within = (game, id) => world.cells.find((h) => [h, ...hexNeighbors(h)].every((n) => world.countryAt(n) === id && world.isWalkable(n) && !game.enemies.at(n) && !world.poiAt(n)));

test('every lord has a trophy, of effects the game knows, and every country a lord', () => {
  assert.deepEqual(Object.keys(TROPHIES).sort(), [...LORD_IDS].sort());
  for (const [id, t] of Object.entries(TROPHIES)) {
    assert.ok(t.name && t.about.endsWith('.'), id);
    assert.ok(countryOfLord(id), id);
    for (const k of Object.keys(t.effects)) assert.ok(Object.hasOwn(NO_EFFECTS, k), `${id}: ${k}`);
    for (const k of Object.keys(t.stats)) assert.ok(['attack', 'defense', 'focus'].includes(k), `${id}: ${k}`);
    assert.ok(Object.keys(t.effects).length + Object.keys(t.stats).length > 0, `${id} does something`);
  }
  assert.deepEqual(trophyEffects([]), {});
  assert.deepEqual(trophyStats(undefined), {});
  assert.ok(LORD_INSIGHT.inner < LORD_INSIGHT.mid && LORD_INSIGHT.mid < LORD_INSIGHT.deep);
});

test('every country has a lair in it, held by its own lord', () => {
  const game = createGame(world);
  assert.deepEqual(world.lairs.map((l) => l.country).sort(), [...COUNTRY_IDS].sort());
  for (const l of world.lairs) {
    assert.equal(world.countryAt(l), l.country);
    assert.deepEqual(siteGuards(game, l).map((e) => e.type), [countryDef(l.country).lord]);
  }
});

test('the green country’s lair is known from the first day, and no other', () => {
  const game = createGame(world);
  for (const l of world.lairs) assert.equal(game.memory.isSighted(l) || game.memory.isKnown(l), l.country === 'greenwood', l.country);
  assert.ok(game.log.some((e) => e.type === 'discovered' && e.lord === 'greymane' && e.known));
  // From a lookout its country's is pinned, once.
  assert.equal(sightLair(game, 'drownmoor').length, 1);
  assert.equal(sightLair(game, 'drownmoor').length, 0);
  assert.ok(game.memory.isSighted(lairOf(game, 'drownmoor')));
});

test('a step into a country not entered this expedition is told once, as a first only the first time ever', () => {
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  assert.deepEqual(game.zoneProgress.countries, ['greenwood'], 'the one it begins in is known, and is not news');
  assert.ok(!game.log.some((e) => e.type === 'countryEntered'));
  const at = within(game, 'emberwood');
  game.player.position = { q: at.q, r: at.r };
  const step = () => turns.perform(game, { type: 'move', to: hexNeighbors(game.player.position).find((h) => world.isWalkable(h) && !game.enemies.at(h)) });
  const r = step();
  assert.ok(r.ok, r.reason);
  assert.deepEqual(r.events.find((e) => e.type === 'countryEntered'), { type: 'countryEntered', country: 'emberwood', name: 'The Emberwood', first: true });
  assert.ok(!step().events.some((e) => e.type === 'countryEntered'));
  game.battle = null; game.scene = null;
  game.expedition.status = 'ended';
  game.progress.history.push({});
  setOut(game);
  game.player.position = { q: at.q, r: at.r };
  assert.equal(enterCountry(game).first, false, 'a later expedition comes back to it');
});

test('killing the Hollow Coin copy and fleeing leaves the real lord and its trophy in place', () => {
  const game = createGame(world);
  const lair = lairOf(game, 'palereach');
  const [lord] = siteGuards(game, lair);
  game.player.position = beside(game, lair);
  game.memory.observe(game.player.position, 5);
  gainRelic(game, 'hollowCoin');
  startBattle(game, [lord]);
  const save = serializeGame(game);
  const copy = save.battle.enemies.find((e) => e.id !== lord.id && e.type === lord.type);
  assert.ok(copy);
  copy.health = 1;
  copy.block = 0;
  const back = restoreGame(save, opts);
  assert.ok(back.ok, back.error);
  const g = back.game;
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const insight = g.progress.insight;
  const hit = turns.perform(g, { type: 'battleBasic', kind: 'attack', target: copy.id });
  assert.ok(hit.events.some((e) => e.type === 'battleEnemyDown' && e.id === copy.id));
  const fled = turns.perform(g, { type: 'battleBasic', kind: 'flee' });
  assert.ok(fled.events.some((e) => e.type === 'battleEnded' && e.outcome === 'fled'));
  assert.equal(siteGuards(g, lair)[0].id, lord.id);
  assert.ok(!fled.events.some((e) => e.type === 'lordSlain' || e.lord));
  assert.equal(g.progress.insight, insight);
  assert.deepEqual(g.progress.trophies, []);
  assert.deepEqual(reload(g).game.progress.trophies, []);
});

test('a lord slain in battle leaves its trophy, its insight, a legendary piece and a calm country, for good', () => {
  const game = createGame(world);
  const lair = lairOf(game, 'barrowdowns');
  const [lord] = siteGuards(game, lair);
  const stand = beside(game, lair);
  game.player.position = { q: stand.q, r: stand.r };
  game.memory.observe(stand, 4);
  const insight = game.progress.insight;
  const ground = world.cells.find((h) => world.countryAt(h) === 'barrowdowns' && world.tileAt(h).terrain === 'hills');
  const step = stepWake(stepContext(game), ground);
  startBattle(game, [lord]);
  const b = game.battle;
  const foes = b.enemies();
  for (const e of foes) e.health = 0;
  game.battle = { ...b, outcome: () => 'won', enemies: () => foes };
  const events = endBattle(game);
  const slain = events.find((e) => e.type === 'lordSlain');
  assert.deepEqual({ ...slain, at: null }, { type: 'lordSlain', enemy: 'barrowKing', country: 'barrowdowns', at: null, insight: 80, won: 1, of: COUNTRIES.length });
  assert.equal(game.progress.insight, insight + 80);
  assert.equal(effectsOf(game).pouch, 1);
  assert.equal(siteGuards(game, lair).length, 0, 'the lair is open');
  assert.ok(stepWake(stepContext(game), ground) < step, 'a step there stirs the land less');
  assert.equal(calmOf(game)(ground), CALM);
  assert.equal(calmOf(game)(world.sanctuary), 0);
  assert.equal(claimTrophy(game, 'barrowKing', lair), null, 'once only');
  const back = reload(game);
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.game.progress.trophies, ['barrowKing']);
});

function searchWolfStones() {
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const lair = lairOf(game, 'greenwood');
  const [lord] = siteGuards(game, lair);
  game.player.position = beside(game, lair);
  game.memory.observe(game.player.position, 4);
  lord.health = 1;
  startBattle(game, [lord]);
  winBattle(turns, game, { sturdy: false });
  assert.deepEqual(game.progress.trophies, ['greymane']);
  assert.deepEqual(relicList(game), [], 'finding the teeth takes a search');
  const search = { type: 'interact', at: { q: lair.q, r: lair.r } };
  const r = turns.perform(game, search);
  assert.ok(r.ok, r.reason);
  return { game, turns, search };
}

test('searching the Wolf Stones guarantees Twin Fang once, even before it enters the random relic pool', () => {
  const { game, turns, search } = searchWolfStones();
  assert.equal(isRelicOpen(game, 'twinFang'), false);
  assert.deepEqual(sceneEvent(game).options.map((o) => o.label), ['Take the teeth']);
  assert.equal(turns.perform(game, { type: 'eventChoose', option: 1 }).reason, 'noOption');
  const back = reload(game);
  assert.ok(back.ok, back.error);
  const r = turns.perform(back.game, { type: 'eventChoose', option: 0 });
  assert.ok(r.ok, r.reason);
  assert.deepEqual(r.events.find((e) => e.type === 'eventResolved').found, { food: 2 });
  assert.deepEqual(r.events.filter((e) => e.type === 'relicFound').map((e) => e.relic), ['twinFang']);
  assert.deepEqual(relicList(back.game), [{ id: 'twinFang', slotted: true }]);
  assert.equal(back.game.scene, null);
  assert.equal(turns.perform(back.game, search).ok, false);
});

test('full slots keep Twin Fang in the Pack and the reveal counts only the food that fits', () => {
  const { game, turns } = searchWolfStones();
  for (const id of ['hollowCoin', 'emberTooth']) gainRelic(game, id);
  const active = relicList(game);
  game.player.inventory.items.food = capOf('food') - 1;
  const r = turns.perform(game, { type: 'eventChoose', option: 0 });
  assert.ok(r.ok, r.reason);
  assert.deepEqual(relicList(game), [...active, { id: 'twinFang', slotted: false }]);
  const [reveal] = spoilsOf(r.events, { relics: relicList(game) });
  assert.equal(reveal.title, 'Twin Fang');
  assert.match(reveal.also, /^Inactive/);
  assert.equal(reveal.more, `${wolfStonesOutcome(r.events).text} · +1 food · 1 food left behind`);
});

test('an unfinished Wolf Stones reliquary resumes at the collar, including when Twin Fang is already carried', () => {
  const { game, turns } = searchWolfStones();
  gainRelic(game, 'twinFang');
  game.player.inventory.items.food = capOf('food');
  Object.assign(game.scene, {
    step: 1, stage: 'pick', after: { option: 0, outcome: 0, from: 1 },
    pick: { pool: 'reliquary', choices: [{ relic: 'hollowCoin' }] },
  });
  const back = reload(game);
  assert.ok(back.ok, back.error);
  assert.deepEqual(sceneEvent(back.game).options.map((o) => o.label), ['Take the teeth']);
  const r = turns.perform(back.game, { type: 'eventChoose', option: 0 });
  assert.ok(r.ok, r.reason);
  assert.equal(r.events.some((e) => e.type === 'relicFound'), false);
  const outcome = wolfStonesOutcome(r.events);
  assert.equal(outcome.reveal, false);
  assert.deepEqual(outcome.lines, ['You already carry Twin Fang', '2 food left behind']);
  assert.deepEqual(relicList(back.game), [{ id: 'twinFang', slotted: true }]);
  assert.equal(back.game.scene, null);
});

test('a trophy works at once, after a reload and on later expeditions', () => {
  const game = createGame(world);
  const { attack, defense, focus } = playerStats(game.player);
  const health = game.player.maxHealth;
  for (const id of ['kilnheart', 'oldWinter', 'paleMoth', 'oldSallow']) claimTrophy(game, id, world.sanctuary);
  const better = { attack: attack + 1, defense: defense + 1, focus: focus + 1, maxHealth: health + 6 };
  assert.deepEqual(playerStats(game.player), better);
  const back = reload(game);
  assert.ok(back.ok, back.error);
  assert.deepEqual(playerStats(back.game.player), better);
  game.expedition.status = 'ended';
  game.progress.history.push({});
  setOut(game);
  assert.deepEqual(playerStats(game.player), better);
});

test('a save with countries or lords that are not there is refused', () => {
  const game = createGame(world);
  for (const [key, bad] of [['countries', ['atlantis']], ['countries', ['greenwood', 'greenwood']], ['trophies', ['wolf']], ['trophies', null]]) {
    const data = JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' })));
    (key === 'countries' ? data.zones.firstLand.progress : data.progress)[key] = bad;
    assert.equal(restoreGame(data, opts).ok, false, `${key}: ${JSON.stringify(bad)}`);
  }
});

test('the Log lists the hunts of the countries known, with the way to a lair once it is found', () => {
  const game = createGame(world);
  let log = huntLog(game);
  assert.deepEqual(log.hunts.map((h) => h.id), ['greymane']);
  assert.match(log.hunts[0].how, /The Wolf Stones, \d+ hexes to the /);
  assert.match(log.note, /Six more/);
  game.zoneProgress.countries.push('palereach');
  log = huntLog(game);
  assert.equal(log.hunts.length, 2);
  assert.match(log.hunts[1].how, /somewhere in the Pale Reach/);
  assert.equal(log.hunts[1].at, null);
  claimTrophy(game, 'greymane', world.sanctuary);
  assert.equal(huntLog(game).hunts[0].done, true);
});

test('what a country and a lord say: the readout and the title', () => {
  for (const c of COUNTRIES) {
    const entered = { type: 'countryEntered', country: c.id, name: c.name, first: true };
    assert.ok(describeHuntEvent(entered).includes(c.line));
    const m = momentOf([entered, { type: 'tierEntered', name: 'Mid Wilds', index: 1 }]);
    assert.deepEqual([m.kind, m.title, m.line], ['country', c.name, c.line], 'the country, not its tier');
    const slain = { type: 'lordSlain', enemy: c.lord, country: c.id, insight: 40 };
    assert.ok(!/undefined|NaN/.test(describeHuntEvent(slain)), describeHuntEvent(slain));
    // (The trophy itself is held up, ui/spoils.js: the title over the map is the country's.)
    const fell = momentOf([slain, entered]);
    assert.deepEqual([fell.kind, fell.title, fell.kicker], ['lord', `${c.name} grows calm`, `${ENEMY_TYPES[c.lord].name} has fallen`]);
    assert.ok(fell.line.includes(`${CALM}%`));
    assert.ok(ENEMY_TYPES[c.lord].lord);
  }
  assert.equal(momentOf([{ type: 'countryEntered', country: 'ashlands', first: false }]).line, undefined);
});

test('a country’s name goes on mapped ground of its own, and only once it is known', () => {
  const known = world.cells.filter((h) => hexDistance(h, world.sanctuary) < 45);
  const names = countryNames(known, world.countryAt, (id) => id !== 'drownmoor');
  assert.ok(names.length >= 2 && names.every((n) => n.id !== 'drownmoor'));
  for (const n of names) assert.equal(world.countryAt(n.at), n.id);
});

test('the button that starts a lord’s fight calls it by its name; any other guard by what it is', () => {
  const held = (type) => interactButton({ direction: 0, poi: { name: 'The Wolf Stones' }, guard: { type, threat: 'dangerous' }, def: {} });
  assert.equal(held('greymane').text, 'Fight Greymane');
  assert.equal(held('redHart').text, 'Fight the Red Hart');
  assert.match(held('greymane').label, /^Fight Greymane that holds The Wolf Stones/);
  assert.equal(held('wolf').text, 'Fight wolf');
  assert.match(held('wolf').label, /^Fight the wolf that holds/);
});

test('the King’s Ring makes room at once for a card left waiting with the pouch full: the save after the fight loads', async () => {
  const { addCard, spareOffer } = await import('../src/systems/pouch.js');
  const game = createGame(world);
  const lair = lairOf(game, 'barrowdowns');
  const [lord] = siteGuards(game, lair);
  game.player.position = { ...beside(game, lair) };
  game.memory.observe(game.player.position, 4);
  while (addCard(game, 'smokeBomb').ok);
  startBattle(game, [lord]);
  // (Left by a beast that fell before the lord in the same fight, whose card the pouch had no room for.)
  game.player.spare = [{ id: 'keenOil', charges: 1 }];
  const b = game.battle;
  const foes = b.enemies();
  for (const e of foes) e.health = 0;
  // (The pouch is full until the ring is won.)
  game.battle = { ...b, outcome: () => 'won', enemies: () => foes };
  endBattle(game);
  assert.equal(effectsOf(game).pouch, 1);
  assert.ok(game.player.pouch.some((c) => c.id === 'keenOil'));
  assert.equal(spareOffer(game), null);
  const back = reload(game);
  assert.ok(back.ok, back.error);
});

test('a trophy from beyond the countries works in a plain game, with no words for it and no place among the lords', () => {
  const progress = { trophies: ['greymane'], reach: { chains: 6, leviathan: true } };
  assert.deepEqual(heldTrophies(progress), ['greymane', 'blackScale']);
  assert.deepEqual(heldTrophies({ ...progress, reach: { chains: 6, leviathan: false } }), ['greymane']);
  assert.deepEqual(heldTrophies(undefined), []);
  assert.deepEqual(trophyStats(['blackScale']), { defense: 1 });
  assert.deepEqual(trophyRows(heldTrophies(progress)).map((r) => r.id), ['greymane']);
  assert.equal(lordsProblem(progress, { countries: [] }), null);
});
