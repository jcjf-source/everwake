/**
 * What a fight pays, and where a place leads (the December review's changes):
 * a lone plain beast pays supplies and every third a technique; packs,
 * guards, elites and scene fights pay a technique; a technique from a plain
 * fight can be traded for a gear card; technique picks are rarer the higher
 * the Wake, with a pity after a dry run; rooms are not repeated within an
 * expedition and the last room of a site is a heart; and a way on or a
 * familiar site carries the mark of what it holds.
 */
import { test } from 'node:test';
import { useSite, openNextChamber } from './helpers/interior.js';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { createTurnSystem } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { SPOILS, DELVE } from '../src/data/expeditionTuning.js';
import { BATTLE_CARDS, RARITIES, TECHNIQUE_IDS } from '../src/data/battleCards.js';
import { EVENTS, validateEventSet } from '../src/data/events.js';
import { POI_TYPES } from '../src/data/pois.js';
import { eventCandidates, prizeOf, PRIZES } from '../src/systems/events.js';
import { drawDeckPick, deckSize, tradeable, MIN_DECK } from '../src/systems/deck.js';
import { scenePick, sceneProblem, spoilsKindOf, offerSpoils } from '../src/systems/sites.js';
import * as eventText from '../src/ui/eventText.js';
import * as enemyText from '../src/ui/enemyText.js';
import { prizeText, placeCard } from '../src/ui/poiText.js';
import { pickContextOf } from '../src/systems/rewards.js';
import { asciiGame } from './helpers/asciiMap.js';
import { winBattle, leaveRooms } from './helpers/battle.js';

const FIELD = [
  '. . . . . . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . . . . . .',
  'S . . . . . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . . . . . .',
];

function setup() {
  const { game, world } = asciiGame(FIELD);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  game.player.position = hex(6, 2);
  game.memory.observe(game.player.position, SIGHT_RADIUS);
  return { game, world, turns };
}
const foe = (game, type, h) => { const e = game.enemies.add(type, h); e.mode = 'hunting'; return e; };
const wait = (turns, game) => turns.perform(game, { type: 'wait' });
const rarityOf = (id) => RARITIES.indexOf(BATTLE_CARDS[id].rarity);
const RARE = RARITIES.indexOf('rare');
/** Fight and beat one lone `type` beside the player; the spoils pick is left up. */
function beat(turns, game, ...typesAt) {
  typesAt.forEach((type, i) => foe(game, type, [hex(7, 2), hex(5, 2), hex(6, 1)][i]));
  wait(turns, game);
  assert.ok(game.battle, 'the fight starts');
  return winBattle(turns, game, { spoils: 'leave' });
}
const answer = (turns, game, choice = null) => { const r = turns.perform(game, { type: 'eventPick', choice }); assert.ok(r.ok, r.reason); return r; };

// ---------------------------------------------------------------- what a fight pays

test('a lone plain beast pays supplies, and every third of them a technique; the readout says which before the fight', () => {
  const { game, turns } = setup();
  const pools = [];
  for (let n = 1; n <= 2 * SPOILS.techniqueEvery.inner; n++) {
    const wolf = game.enemies.add('wolf', hex(12, 2 + (n % 2)));
    const expected = n % SPOILS.techniqueEvery.inner === 0 ? 'technique' : 'supplies';
    assert.equal(spoilsKindOf(game, wolf), expected, `fight ${n}`);
    game.enemies.kill(wolf);
    const r = beat(turns, game, 'wolf');
    const offered = r.events.find((e) => e.type === 'spoilsOffered');
    pools.push(offered.pool);
    assert.equal(scenePick(game).pool, offered.pool);
    assert.equal(sceneProblem(JSON.parse(JSON.stringify(game.scene)), game), null, 'the pick can be saved');
    if (offered.pool === 'satchel') {
      assert.equal(game.scene.trade, undefined);
      assert.equal(scenePick(game).spoils, true);
      assert.equal(eventText.pickView(scenePick(game), pickContextOf(game)).text, eventText.SUPPLIES_TEXT);
      assert.ok(scenePick(game).choices.every((c) => c.items || c.card), 'supplies or a charged card');
    }
    answer(turns, game, null); // take nothing: no trade follows nothing taken
    assert.equal(game.scene, null);
    assert.equal(game.expedition.tally.beastWins, n);
  }
  assert.deepEqual(pools, ['satchel', 'satchel', 'technique', 'satchel', 'satchel', 'technique']);
  // What the readout says of a beast, a guard and an elite.
  const again = game.enemies.add('wolf', hex(14, 3));
  assert.match(enemyText.describeEnemyHex('x', again, 'idle', 'beneath', spoilsKindOf(game, again)), /Beaten alone, it pays in supplies$/);
  again.elite = ['enraged'];
  assert.equal(spoilsKindOf(game, again), 'technique');
  assert.equal(spoilsKindOf(game, { type: 'skeleton', site: hex(1, 1) }), 'technique');
});

test('a pack pays a technique, and it can be traded for a gear card of your choice', () => {
  const { game, turns } = setup();
  const r = beat(turns, game, 'wolf', 'wolf');
  assert.equal(r.events.find((e) => e.type === 'spoilsOffered').pool, 'technique');
  assert.equal(game.expedition.tally.beastWins, 0, 'a pack is not a lone beast');
  assert.equal(game.scene.trade, true);
  const before = deckSize(game);
  const technique = scenePick(game).choices[0].technique;
  let p = answer(turns, game, 0);
  assert.deepEqual(p.events.at(-1), { type: 'tradeOffered', at: game.scene.at, technique });
  const trade = scenePick(game);
  assert.deepEqual([trade.pool, trade.trade], ['cut', true]);
  assert.deepEqual(trade.choices.map((c) => c.cut), tradeable(game));
  const view = eventText.pickView(trade, pickContextOf(game));
  assert.deepEqual([view.title, view.text, view.skip.text], ['Cut which card?', eventText.TRADE_TEXT, 'Keep every card']);
  // Keeping everything is asked first; only a trade asks (a technique, or a cut you came for, shows its cards at once).
  assert.deepEqual([view.ask.text, view.ask.keep.text, view.ask.open.text], [eventText.TRADE_ASK, 'Keep every card', 'Cut a card…']);
  assert.equal(eventText.pickView({ pool: 'cut', choices: trade.choices }, pickContextOf(game)).ask, undefined);
  assert.equal(eventText.describeSceneEvent({ type: 'rewardPicked', pool: 'cut', picked: null, applied: [] }), 'You keep every card');
  assert.equal(sceneProblem(JSON.parse(JSON.stringify(game.scene)), game), null);
  p = answer(turns, game, trade.choices.findIndex((c) => c.cut === 'brace'));
  assert.equal(game.scene, null);
  assert.deepEqual(game.player.deck.cut, { brace: 1 });
  assert.deepEqual(game.player.deck.techniques, [technique]);
  assert.equal(deckSize(game), before, 'one in, one out');

  // Keeping them all is a choice too; and a deck at its smallest is offered no trade.
  const g = setup();
  beat(g.turns, g.game, 'wolf', 'wolf');
  answer(g.turns, g.game, 0);
  answer(g.turns, g.game, null);
  assert.deepEqual(g.game.player.deck.cut, {});
  assert.equal(deckSize(g.game), before + 1);
  // The trade never takes a deck below its smallest: at MIN_DECK the technique makes it one more, and the trade one less.
  const small = setup();
  small.game.player.deck = { techniques: [], honed: [], cut: { slash: 2, brace: 1 } };
  assert.equal(deckSize(small.game), MIN_DECK);
  assert.deepEqual(tradeable(small.game), [], 'nothing to trade away before the technique comes');
  beat(small.turns, small.game, 'wolf', 'wolf');
  answer(small.turns, small.game, 0);
  assert.equal(scenePick(small.game).trade, true);
  answer(small.turns, small.game, 0);
  assert.equal(deckSize(small.game), MIN_DECK);
});

test('the technique an elite or a guard pays adds on top: no trade', () => {
  const { game } = setup();
  let ev = offerSpoils(game, { reward: 'rare' });
  assert.equal(ev[0].pool, 'technique');
  assert.equal(game.scene.trade, undefined);
  game.scene = null;
  ev = offerSpoils(game, { master: true });
  assert.deepEqual([game.scene.trade, game.scene.master], [undefined, true]);
  // A saved scene that claims a trade where none can be is refused.
  const bad = JSON.parse(JSON.stringify(game.scene));
  bad.trade = true;
  assert.match(sceneProblem(bad, game), /trade/);
});

// ---------------------------------------------------------------- rarity

test('technique picks are rarer the higher the Wake, and never a legendary short of the Deep Frontier', () => {
  const { game } = setup();
  game.progress.techniques = [...TECHNIQUE_IDS]; // everything known, so only the weights decide
  const share = (step, tier = 0) => {
    let rare = 0; let all = 0;
    for (let k = 0; k < 400; k++) {
      for (const c of drawDeckPick(game, 'technique', (n) => (k * 7919 + n * 104729 + 13) >>> 0, 0, tier, { rarityStep: step })) {
        all += 1;
        if (rarityOf(c.technique) >= RARE) rare += 1;
      }
    }
    return rare / all;
  };
  const [quiet, restless, surging] = [0, SPOILS.rarityStep.restless, SPOILS.rarityStep.surging].map((s) => share(s));
  assert.ok(restless > quiet && surging > restless, `${quiet} < ${restless} < ${surging}`);
  // The one not yet known: a step looks one tier further, but a legendary stays in the Deep Frontier.
  game.progress.techniques = TECHNIQUE_IDS.filter((id) => BATTLE_CARDS[id].tier === 1);
  const fresh = (step, tier) => new Set(Array.from({ length: 300 }, (_, k) => drawDeckPick(game, 'technique', (n) => (k * 31337 + n * 7 + 1) >>> 0, 0, tier, { rarityStep: step }).at(-1).technique));
  assert.ok([...fresh(0, 0)].every((id) => BATTLE_CARDS[id].tier === 1), 'Quiet, Inner Wilds: the first tier only');
  assert.ok([...fresh(1, 0)].some((id) => BATTLE_CARDS[id].tier === 2), 'Restless: the second tier shows');
  assert.ok([...fresh(2, 1)].every((id) => BATTLE_CARDS[id].rarity !== 'legendary'), 'no legendary in the Mid Wilds');
});

test('pity: after a run of technique picks with nothing rare in them, the next holds a rare', () => {
  const { game } = setup();
  const t = game.expedition.tally;
  assert.equal(t.dryPicks, 0);
  let seen = 0;
  for (let i = 0; i < 12; i++) {
    game.clock.turn += 1; // a new draw each time
    const dry = t.dryPicks;
    const ev = offerSpoils(game);
    const rich = scenePick(game).choices.some((c) => rarityOf(c.technique) >= RARE);
    if (dry >= SPOILS.pity) {
      assert.ok(rich, 'the pick after a dry run holds a rare or better');
      assert.equal(ev[0].pity, true);
      seen += 1;
    }
    assert.equal(t.dryPicks, rich ? 0 : dry + 1);
    game.scene = null;
  }
  assert.ok(seen >= 1, 'a new game in the Inner Wilds does come to it');
});

// ---------------------------------------------------------------- rooms

test('hearts are well formed, never a first scene, and each kind of site with rooms has some in every tier', () => {
  assert.deepEqual(validateEventSet(EVENTS.list), []);
  const hearts = EVENTS.list.filter((d) => d.heart);
  assert.ok(hearts.length >= 6);
  for (const site of Object.values(POI_TYPES).filter((p) => p.rooms).map((p) => p.id)) {
    for (const tier of ['inner', 'mid', 'deep']) {
      assert.ok(hearts.filter((d) => d.sites.includes(site) && d.tiers.includes(tier)).length >= 3, `${site} ${tier}`);
      assert.ok(eventCandidates(EVENTS, { site, tier }).every((d) => !d.heart), 'never drawn as the first scene of a site');
    }
  }
  for (const d of hearts) assert.ok(prizeOf(d, EVENTS.byId).prize, `${d.id} leads somewhere`);
});

test('the last room of a site is a heart, and no room comes twice in an expedition while others fit', () => {
  const { game, world, turns } = setup();
  const sites = [hex(8, 2), hex(11, 2), hex(14, 2)];
  sites.forEach((h, i) => world.setPoi(h, 'ruins', 2, `Ruin ${i}`));
  for (const h of sites) game.changes.recordSiteEvent(h, 'ruinsCollapsedHall', game.expedition.number);
  const entered = [];
  for (const at of sites) {
    game.player.position = hex(at.q - 1, at.r);
    game.memory.observe(game.player.position, SIGHT_RADIUS);
    // (Ruins are walked into: the first room come to holds the site's own scene.)
    assert.ok(useSite(turns, game, at).ok);
    // Do the room (its plain option), then walk on: the last room, so a heart.
    const option = EVENTS.byId.ruinsCollapsedHall.options.findIndex((o) => !o.requires);
    assert.ok(turns.perform(game, { type: 'eventChoose', option }).ok);
    for (let i = 0; i < 4 && scenePick(game); i++) answer(turns, game, null);
    assert.equal(game.scene, null);
    assert.ok(openNextChamber(turns, game).ok);
    const room = game.scene.id;
    assert.equal(EVENTS.byId[room].heart, true, `${room} is a heart`);
    assert.ok(!entered.includes(room), `${room} was entered already this expedition`);
    entered.push(room);
    assert.deepEqual(game.expedition.tally.rooms, entered);
    // Leave the heart be (out of the scene, and of the ruin, however they stand).
    game.scene = null;
    game.interior = null;
  }
  assert.equal(new Set(entered).size, 3, 'three ruins, three different hearts');
  leaveRooms(turns, game);
});

// ---------------------------------------------------------------- prize marks

test('the mark of what a place holds: the best it can pay, and whether some way through it comes to a fight', () => {
  assert.deepEqual([...PRIZES], ['relic', 'gear', 'deck', 'card', 'supplies', 'materials', 'knowledge']);
  assert.deepEqual(prizeOf(EVENTS.byId.ruinsSentry, EVENTS.byId), { prize: 'relic', fight: true });
  assert.equal(prizeText('ruinsSentry'), 'Holds a relic · a fight');
  assert.deepEqual(prizeOf(EVENTS.byId.caveQuietLedge, EVENTS.byId), { prize: 'deck', fight: false });
  assert.equal(prizeText('caveQuietLedge'), 'Holds something for your deck');
  assert.equal(prizeText('noSuchEvent'), null);
  for (const d of EVENTS.list) {
    const { prize } = prizeOf(d, EVENTS.byId);
    assert.ok(prize === null || PRIZES.includes(prize), d.id);
  }
  // On the place card: only for a kind of site that is familiar, and only while it is unspent.
  const o = { poi: { type: 'ruins', name: 'Old fort', uses: 1 }, def: POI_TYPES.ruins, left: 1, event: 'ruinsSentry', direction: 0 };
  assert.deepEqual(placeCard(o).lines.filter((l) => l.kind === 'prize'), [{ kind: 'prize', text: 'Holds a relic · a fight' }]);
  assert.deepEqual(placeCard({ ...o, familiar: false }).lines.filter((l) => l.kind === 'prize'), []);
  assert.deepEqual(placeCard({ ...o, left: 0 }).lines.filter((l) => l.kind === 'prize'), []);
});
