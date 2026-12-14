import { insideLayout } from '../src/systems/interior.js';
import { findPath } from '../src/world/pathfinding.js';
import { CAMP_EVENTS } from '../src/data/events/camp.js';
import { CHEST_EVENTS } from '../src/data/events/chest.js';
import { SHRINE_EVENTS } from '../src/data/events/shrine.js';
import { CAVE_EVENTS } from '../src/data/events/cave.js';
import { POI_TYPE_IDS } from '../src/data/pois.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexDistance, hexNeighbors } from '../src/world/hex.js';
import { EVENTS } from '../src/data/events.js';
import { RUINS_EVENTS } from '../src/data/events/ruins.js';
import { eventCandidates } from '../src/systems/events.js';
import { APPLIED_EFFECTS, unappliedEffects, siteEventOf, sceneEvent, scenePick, sceneProblem } from '../src/systems/sites.js';
import { poiState } from '../src/systems/pois.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { createCombatReactions, battleRulesOf, fightTermsOf } from '../src/systems/battleFlow.js';
import { sureTerms, optionsOf } from '../src/systems/events.js';
import { createWorld } from '../src/world/world.js';
import { tierOf } from '../src/world/tiers.js';
import { sightRadiusOf } from '../src/systems/expedition.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import { countOf } from '../src/systems/inventory.js';

import * as clockText from '../src/ui/clockText.js';
import * as eventText from '../src/ui/eventText.js';
import * as poiText from '../src/ui/poiText.js';
import { asciiGame } from './helpers/asciiMap.js';
import { winBattle, fleeBattle, leaveRooms } from './helpers/battle.js';

// ---------------------------------------------------------------- the ruins events

test('the ruins have eight events for the Inner and Mid Wilds and four for the Deep Frontier, all of them playable now', () => {
  // (The hearts, a ruin's last rooms, are counted in their own test.)
  const drawn = RUINS_EVENTS.filter((d) => !d.followUp && !d.heart);
  assert.equal(drawn.filter((d) => !d.tiers.includes('deep')).length, 8);
  assert.equal(drawn.filter((d) => d.tiers.includes('deep')).length, 4, 'W08: deep ruins have events');
  for (const d of RUINS_EVENTS) {
    assert.deepEqual(d.sites, ['ruins'], d.id);
    assert.deepEqual(unappliedEffects(d), [], `${d.id} uses only effects the game applies (${APPLIED_EFFECTS.join(', ')})`);
    assert.ok(d.options.length >= 2, `${d.id}: a choice, not a single button`);
  }
  for (const tier of ['inner', 'mid']) assert.ok(eventCandidates(EVENTS, { site: 'ruins', tier }).length >= 6, tier);
  // Some option in the set shows each kind of need the panel greys.
  const needs = new Set(RUINS_EVENTS.flatMap((d) => d.options.flatMap((o) => Object.keys(o.requires ?? {}))));
  for (const k of ['tool', 'items', 'minHealth']) assert.ok(needs.has(k), k);
});

test('W08: every site type has events in every tier, all of them playable now, so no site falls back on its finds', () => {
  for (const [site, list] of [['camp', CAMP_EVENTS], ['chest', CHEST_EVENTS], ['shrine', SHRINE_EVENTS], ['cave', CAVE_EVENTS]]) {
    for (const d of list) {
      assert.deepEqual(d.sites, [site], d.id);
      assert.deepEqual(unappliedEffects(d), [], `${d.id} uses only effects the game applies`);
      assert.ok(d.options.length >= 2, `${d.id}: a choice, not a single button`);
    }
  }
  for (const site of POI_TYPE_IDS.filter((id) => id !== 'waystone' && id !== 'pass')) { // W09: waystones hold no events; the pass has its own scene
    for (const tier of ['inner', 'mid', 'deep']) {
      assert.ok(eventCandidates(EVENTS, { site, tier, wake: 0 }).length >= 2, `${site} ${tier}: at least two to draw from`);
      assert.ok(eventCandidates(EVENTS, { site, tier, wake: 130 }).length >= 2, `${site} ${tier} at Breaking`);
    }
  }
  // The shrine's old reveal is an option at every shrine.
  for (const d of SHRINE_EVENTS) assert.ok(d.options.some((o) => !o.requires && o.outcomes.every((out) => out.effects.some((e) => e.reveal))), `${d.id}: an option that maps the land`);
});

// ---------------------------------------------------------------- scenes on a small map

const MAP = [
  'S . . . . . . . . . . .',
  '. . . . . . . . . . . .',
  '. . . . . . . . . . . .',
  '. . . . . . . . . . . .',
];

/** Ruins three hexes out and a second ruins further on; the player stands beside the first. */
function setup(id = null) {
  const { game, world } = asciiGame(MAP);
  world.setPoi(hex(3, 1), 'ruins', 3, 'Broken chapel');
  world.setPoi(hex(8, 1), 'ruins', 2, 'Old waystation');
  game.player.position = hex(2, 1);
  game.memory.observe(game.player.position, 8);
  if (id) game.changes.recordSiteEvent(hex(3, 1), id, 1);
  return { game, world, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}
const enter = (turns, game, at = hex(3, 1)) => turns.perform(game, { type: 'interact', at });
const choose = (turns, game, option) => turns.perform(game, { type: 'eventChoose', option });

test('using ruins opens the scene of its event: the site is spent, and only its options can be taken', () => {
  const { game, turns } = setup();
  const r = enter(turns, game);
  assert.equal(r.ok, true, r.reason);
  const id = r.events[0].event;
  assert.ok(EVENTS.byId[id], 'an event was drawn');
  assert.deepEqual(r.events[0], { type: 'interacted', at: hex(3, 1), poi: 'ruins', name: 'Broken chapel', use: 1, left: 0, found: {}, event: id });
  // Ruins in the Inner Wilds go two rooms deep: the scene remembers which it is in.
  assert.deepEqual(game.scene, { at: hex(3, 1), id, step: 0, stage: 'choose', after: null, pick: null, delve: { depth: 1, max: 2, seen: [id] } });
  assert.deepEqual(game.progress.familiar, { ruins: 1 });
  assert.equal(poiState(game, hex(3, 1)).left, 0);
  assert.deepEqual(game.changes.siteEvent(hex(3, 1)), { id, expedition: 1 });
  for (const action of [{ type: 'wait' }, { type: 'move', to: hex(1, 1) }, { type: 'interact', at: hex(3, 1) }]) {
    assert.equal(turns.perform(game, action).reason, 'inScene', action.type);
  }
  assert.equal(choose(turns, game, 9).reason, 'noOption');
  assert.equal(poiText.describeInteracted(r.events[0]), `Searched Broken chapel (ruins): ${EVENTS.byId[id].title}`);
  // The draw is the seed's: the same site in the same world gets the same event.
  assert.equal(setup().game && enter(setup().turns, setup().game).events[0].event, id);
});

test('an option is not a turn; its outcome applies, is told, tallied, and ends the scene', () => {
  const { game, turns } = setup('ruinsWalledGarden');
  enter(turns, game);
  const turn = game.clock.turn;
  const herbs = countOf(game.player.inventory, 'herbs');
  const r = choose(turns, game, 0); // Pick what you know
  assert.equal(r.ok, true, r.reason);
  assert.equal(game.clock.turn, turn, 'no time passes');
  assert.equal(r.events[0].type, 'eventResolved');
  assert.deepEqual(r.events[0].applied, [{ kind: 'items', items: { herbs: 2 } }]);
  assert.deepEqual(r.events[0].found, { herbs: 2 });
  assert.equal(countOf(game.player.inventory, 'herbs'), herbs + 2);
  // The room is done; the ruins go on (going deeper is its own test). Leaving ends the scene.
  assert.equal(scenePick(game).pool, 'rooms');
  leaveRooms(turns, game);
  assert.equal(game.scene, null);
  assert.equal(game.expedition.tally.found.herbs, 2);
  assert.equal(clockText.describeEvents(r.events), 'Pick what you know · Found: 2 herbs');
  assert.equal(turns.perform(game, { type: 'wait' }).ok, true, 'the world goes on');
});

test('a heal is capped at full health; an unmet option is refused and changes nothing', () => {
  const { game, turns } = setup('ruinsWalledGarden');
  game.player.health = game.player.maxHealth - 2;
  enter(turns, game);
  const r = choose(turns, game, 2); // Sit a while in the sun: heal 6, +4 Wake
  assert.deepEqual(r.events[0].applied, [{ kind: 'heal', amount: 2 }, { kind: 'wake', amount: 4 }]);
  assert.equal(game.player.health, game.player.maxHealth);

  const g = setup('ruinsDryWell');
  enter(g.turns, g.game);
  const before = JSON.stringify(g.game.scene);
  assert.equal(choose(g.turns, g.game, 0).reason, 'unmet', 'no rope yet');
  assert.equal(choose(g.turns, g.game, 2).reason, 'unmet', 'no wood');
  assert.equal(JSON.stringify(g.game.scene), before);
});

test('taking what an option requires takes it from the pack', () => {
  const { game, turns } = setup('ruinsTowerStair');
  game.player.inventory.items.wood = 3;
  enter(turns, game);
  const known = game.memory.knownCount;
  const r = choose(turns, game, 1); // Shore up the gaps: −2 wood, +3 Wake, reveal 6
  assert.equal(r.ok, true, r.reason);
  assert.equal(countOf(game.player.inventory, 'wood'), 1);
  assert.deepEqual(r.events[0].applied[1], { kind: 'wake', amount: 3 });
  assert.equal(r.events[0].applied[2].kind, 'reveal');
  assert.equal(game.memory.knownCount - known, r.events[0].applied[2].mapped);
  assert.equal(eventText.describeApplied(r.events[0].applied[0]), 'Lost: 2 wood');
});

test('a reward is a pick of 1 of 3 (W04): the scene waits for it, then ends', () => {
  const { game, turns } = setup('ruinsTowerStair');
  enter(turns, game);
  const r = choose(turns, game, 2); // Search the guardroom: a satchel
  assert.deepEqual(r.events[0].applied, [{ kind: 'reward', pool: 'satchel', offered: 3 }]);
  assert.equal(game.scene.stage, 'pick');
  assert.equal(sceneEvent(game), null, 'no options while the pick is up');
  assert.equal(scenePick(game).pool, 'satchel');
  assert.equal(scenePick(game).choices.length, 3);
  assert.equal(new Set(scenePick(game).choices.map((c) => Object.keys(c)[0])).size >= 2, true, 'different kinds of thing');
  assert.equal(choose(turns, game, 0).reason, 'noScene', 'options wait');
  assert.equal(turns.perform(game, { type: 'wait' }).reason, 'inScene');
  assert.equal(turns.perform(game, { type: 'eventPick', choice: 3 }).reason, 'noChoice');
  const turn = game.clock.turn;
  const choice = scenePick(game).choices[0];
  const p = turns.perform(game, { type: 'eventPick', choice: 0 });
  assert.equal(p.ok, true, p.reason);
  assert.equal(game.clock.turn, turn, 'not a turn');
  assert.equal(p.events[0].type, 'rewardPicked');
  assert.deepEqual(p.events[0].picked, choice);
  leaveRooms(turns, game);
  assert.equal(game.scene, null);
  if (choice.items) for (const [id, n] of Object.entries(choice.items)) assert.ok(countOf(game.player.inventory, id) >= n, id);
  // Taking nothing is a choice too.
  const g = setup('ruinsTowerStair');
  enter(g.turns, g.game);
  choose(g.turns, g.game, 2);
  const before = JSON.stringify(g.game.player);
  const none = g.turns.perform(g.game, { type: 'eventPick', choice: null });
  assert.equal(none.ok, true);
  assert.equal(none.events[0].picked, null);
  assert.equal(JSON.stringify(g.game.player), before);
  leaveRooms(g.turns, g.game);
  assert.equal(g.game.scene, null);
});

test('a battle in a scene: won, the outcome goes on; fled, it is lost', () => {
  const { game, turns } = setup('ruinsSentry');
  enter(turns, game);
  let r = choose(turns, game, 0); // Fight your way past
  assert.ok(game.battle, 'a battle starts');
  assert.deepEqual(r.events[0].applied, [{ kind: 'battle', enemies: ['skeleton'] }]);
  assert.equal(game.scene.stage, 'battle');
  // The scene sets the terms of its fight (data/battleModifiers.js): you chose the moment, so your first card doesn't count towards the turn's two.
  const started = r.events.find((e) => e.type === 'battleStarted');
  assert.deepEqual(started.terms, ['readied']);
  assert.deepEqual(fightTermsOf(game), ['readied']);
  assert.equal(game.battle.rules().firstQuick, battleRulesOf(game, []).firstQuick);
  assert.equal(game.battle.turnState().free, game.battle.rules().firstQuick);
  assert.ok(game.battle.rules().firstQuick >= 1);
  // An option that is sure to fight says so on its button; one that only may does not give it away.
  const sentry = EVENTS.byId.ruinsSentry;
  assert.deepEqual(sureTerms(sentry.options[0]), ['readied']);
  assert.deepEqual(sureTerms(sentry.options[1]), []);
  assert.match(eventText.optionButtons(optionsOf(sentry, { items: {}, health: 20, wake: 0, tools: [], relics: [], knowledge: [] }))[0].risk ?? '', /Ready for it$/);
  assert.deepEqual(game.scene.after, { option: 0, outcome: 0, from: 1 });
  assert.equal(sceneEvent(game), null, 'no options while it is fought');
  assert.equal(choose(turns, game, 0).reason, 'inBattle');
  r = winBattle(turns, game, { spoils: 'leave' });
  // The spoils first: a technique pick in the same scene, which still remembers where it was.
  assert.ok(r.events.some((e) => e.type === 'spoilsOffered'));
  assert.deepEqual([game.scene.stage, game.scene.pick.pool], ['pick', 'technique']);
  assert.deepEqual(game.scene.after, { option: 0, outcome: 0, from: 1 });
  const technique = game.scene.pick.choices[1].technique;
  r = turns.perform(game, { type: 'eventPick', choice: 1 });
  assert.ok(r.ok, r.reason);
  assert.deepEqual(game.player.deck.techniques, [technique]);
  // The trade first (a gear card can make way for it), the scene still remembering where it was; here, none is cut.
  assert.deepEqual([r.events.at(-1).type, game.scene.pick.pool, game.scene.trade], ['tradeOffered', 'cut', undefined]);
  assert.deepEqual(game.scene.after, { option: 0, outcome: 0, from: 1 });
  assert.equal(sceneProblem(JSON.parse(JSON.stringify(game.scene)), game), null, 'and it can be saved there');
  r = turns.perform(game, { type: 'eventPick', choice: null });
  assert.ok(r.ok, r.reason);
  // Then the scene goes on: the outcome's own reward.
  assert.deepEqual(r.events[0].applied.map((a) => a.kind), ['reward']);
  assert.equal(game.scene.stage, 'pick', 'then the pick');
  assert.notEqual(game.scene.pick.pool, 'technique');
  assert.equal(turns.perform(game, { type: 'eventPick', choice: 0 }).ok, true);
  leaveRooms(turns, game);
  assert.equal(game.scene, null);

  const g = setup('ruinsSentry');
  enter(g.turns, g.game);
  choose(g.turns, g.game, 0);
  r = fleeBattle(g.turns, g.game);
  assert.ok(r.events.some((e) => e.type === 'eventAbandoned' && e.outcome === 'fled'));
  assert.equal(g.game.scene, null);
});

test('a chain goes on to the follow-up at the same site, after its battle if it has one', () => {
  const { game, turns } = setup('ruinsSealedDoor');
  // The site is in the Inner Wilds on this map; a recorded event is the site's whatever its tier.
  enter(turns, game);
  for (let i = 0; i < 6 && game.scene?.id === 'ruinsSealedDoor'; i++) {
    choose(turns, game, 0); // Break the seal
    if (game.battle) winBattle(turns, game);
  }
  assert.equal(game.scene.id, 'ruinsSealedVault');
  assert.equal(game.scene.stage, 'choose');
  // The follow-up is still a room of the ruins' delve, so the save of it loads.
  assert.deepEqual(game.scene.delve.seen, ['ruinsSealedDoor']);
  assert.equal(sceneProblem(JSON.parse(JSON.stringify(game.scene)), game), null);
  choose(turns, game, 2); // both, and something comes, after the pick
  assert.equal(game.scene.stage, 'pick');
  const r = turns.perform(game, { type: 'eventPick', choice: 0 });
  assert.equal(r.events[0].type, 'rewardPicked');
  const spawn = r.events[0].applied.find((a) => a.kind === 'spawn');
  assert.ok(spawn.at, 'room for it');
  assert.ok(hexDistance(spawn.at, hex(3, 1)) <= 2);
  assert.equal(game.enemies.at(spawn.at).mode, 'hunting');
  leaveRooms(turns, game);
  assert.equal(game.scene, null);
});

test('an enemy upon the player holds off the turn a scene opens, so no battle starts under a choice', () => {
  const { game, turns } = setup('ruinsWalledGarden');
  game.enemies.add('wolf', hex(1, 1), game.enemies.nextId, { mode: 'hunting' });
  const r = enter(turns, game);
  assert.equal(r.ok, true, r.reason);
  assert.equal(game.battle, null);
  assert.equal(game.scene.stage, 'choose');
  assert.equal(r.events.some((e) => e.type === 'enemyEngaged'), false);
  assert.equal(sceneProblem(JSON.parse(JSON.stringify(game.scene)), game), null, 'the save of it loads');
  // Once the scene is over, the wolf comes on as usual.
  choose(turns, game, 2); // Sit a while in the sun: the room is done
  leaveRooms(turns, game);
  assert.equal(game.scene, null);
  for (let i = 0; i < 3 && !game.battle; i++) turns.perform(game, { type: 'wait' });
  assert.ok(game.battle, 'the fight comes on a later turn');
});

test('a scene’s damage that leaves no health defeats the player (forced outcome)', () => {
  const { game, turns } = setup('ruinsWalledGarden');
  enter(turns, game);
  game.player.health = 1;
  // Find a step whose roll for "Pick everything" is the biting outcome.
  for (let step = 0; step < 32; step++) {
    game.scene.step = step;
    const r = choose(turns, game, 1);
    if (r.events.some((e) => e.type === 'defeated')) {
      assert.equal(game.scene, null);
      assert.equal(game.expedition.status, 'ended');
      return;
    }
    // Not this time: reopen the scene for the next try.
    game.scene = { at: hex(3, 1), id: 'ruinsWalledGarden', step: 0, stage: 'choose', after: null, pick: null };
    game.player.health = 1;
  }
  assert.fail('no step gave the biting outcome');
});

test('events met this expedition are not drawn again while others fit; ruins searched before W03 keep their finds', () => {
  const { game } = setup();
  const first = siteEventOf(game, game.world.poiAt(hex(3, 1)));
  game.changes.recordPoiUse(hex(3, 1), 3);
  game.changes.recordSiteEvent(hex(3, 1), first, 1);
  const seen = new Set([first]);
  // Every other inner event is drawn before one repeats.
  const inner = eventCandidates(EVENTS, { site: 'ruins', tier: 'inner' }).length;
  for (let i = 0; i < inner - 1; i++) {
    const at = hex(5 + (i % 6), 3);
    game.world.setPoi(at, 'ruins', 1, `R${i}`);
    const id = siteEventOf(game, game.world.poiAt(at));
    assert.ok(!seen.has(id), `${id} again`);
    seen.add(id);
    game.changes.recordPoiUse(at, 1);
    game.changes.recordSiteEvent(at, id, 1);
  }
  assert.equal(seen.size, inner);
  const old = setup();
  old.game.changes.recordPoiUse(hex(3, 1), 1);
  assert.equal(siteEventOf(old.game, old.world.poiAt(hex(3, 1))), null);
  const r = enter(old.turns, old.game);
  assert.equal(r.events[0].event, undefined);
  assert.equal(r.events[0].left, 1);
  assert.equal(old.game.scene, null);
});

// ---------------------------------------------------------------- saves

const R = 40;
const world = createWorld('everwake', R);
const opts = { radius: R, makeWorld: () => world };
const roundTrip = (game) => restoreGame(JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' }))), opts);

/** A real-world game standing beside an Inner Wilds ruins, with enemies near it gone. */
function realGame() {
  const game = createGame(world);
  const poi = world.pois.find((p) => p.type === 'ruins' && tierOf(world, p) === 'inner');
  const spot = hexNeighbors(poi).find((h) => world.isWalkable(h) && !game.enemies.at(h));
  for (const e of game.enemies.list) if (hexDistance(e.position, poi) <= 6) game.enemies.kill(e);
  game.player.position = spot;
  game.memory.observe(spot, sightRadiusOf(game));
  return { game, poi, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}

test('a scene under way is saved and resumed, and one that does not fit is refused', () => {
  const { game, poi, turns } = realGame();
  const r = enter(turns, game, poi);
  assert.equal(r.ok, true, r.reason);
  const back = roundTrip(game);
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.game.scene, game.scene);
  assert.deepEqual(back.game.changes.siteEvents(), game.changes.siteEvents());
  const base = JSON.stringify(serializeGame(game, { savedAt: 'x' }));
  const rejects = (mutate, re) => {
    const d = JSON.parse(base);
    mutate(d);
    const res = restoreGame(d, opts);
    assert.equal(res.ok, false, String(re));
    assert.match(res.error, re);
  };
  rejects((d) => { d.scene.id = 'nope'; }, /cannot be there|rooms/);
  rejects((d) => { d.scene.stage = 'battle'; }, /battle/);
  // Through the scene and its save, step for step.
  const option = sceneEvent(game).options.findIndex((o) => !o.requires);
  const a = choose(turns, game, option);
  const b = choose(turns, back.game, option);
  assert.deepEqual(b.events, a.events);
});

test('a scene waiting on a reward pick (W04) is saved and resumed; a pick that does not fit is refused', () => {
  const { game, poi, turns } = realGame();
  game.changes.recordSiteEvent(poi, 'ruinsTowerStair', 1);
  enter(turns, game, poi);
  choose(turns, game, 2); // Search the guardroom: a satchel
  assert.equal(game.scene.stage, 'pick');
  const back = roundTrip(game);
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.game.scene, game.scene);
  const base = JSON.stringify(serializeGame(game, { savedAt: 'x' }));
  const rejects = (mutate, re) => {
    const d = JSON.parse(base);
    mutate(d);
    const res = restoreGame(d, opts);
    assert.equal(res.ok, false, String(re));
    assert.match(res.error, re);
  };
  rejects((d) => { d.scene.pick.pool = 'cache'; }, /pending effects/);
  rejects((d) => { d.scene.pick.choices = []; }, /1 or more/);
  rejects((d) => { d.scene.pick.choices.push(d.scene.pick.choices[0]); }, /twice/);
  rejects((d) => { d.scene.pick.choices[0] = { gold: 3 }; }, /malformed/);
  rejects((d) => { d.scene.pick.choices[0] = { items: { gold: 3 } }; }, /impossible items/);
  rejects((d) => { d.scene.pick = null; }, /malformed/);
  rejects((d) => { d.scene.stage = 'choose'; }, /nothing pending/);
  const a = turns.perform(game, { type: 'eventPick', choice: 1 });
  const b = turns.perform(back.game, { type: 'eventPick', choice: 1 });
  assert.deepEqual(b.events, a.events);
});

test('W08: a shrine opens its scene like any site; reading it maps the land', () => {
  const { game, world, turns } = setup();
  world.setPoi(hex(2, 2), 'shrine', 1, 'Wayshrine');
  game.changes.recordSiteEvent(hex(2, 2), 'shrineMossStele', 1);
  const r = enter(turns, game, hex(2, 2));
  assert.equal(r.ok, true, r.reason);
  assert.equal(game.scene.id, 'shrineMossStele');
  assert.equal(r.events[0].event, 'shrineMossStele');
  assert.match(poiText.describeInteracted(r.events[0]), /^Read Wayshrine \(shrine\): The moss-grown stele$/);
  const read = choose(turns, game, 0);
  assert.equal(read.ok, true, read.reason);
  assert.equal(game.scene, null, 'the scene is over');
  assert.ok(read.events[0].applied.some((a) => a.kind === 'reveal'), 'the land around is mapped');
});

test('W08: chests, camps and caves open scenes too, each drawn from its own type and tier', () => {
  for (const type of ['chest', 'camp', 'cave']) {
    const { game, world, turns } = setup();
    world.setPoi(hex(2, 2), type, 1, `Test ${type}`);
    let r = enter(turns, game, hex(2, 2));
    assert.equal(r.ok, true, `${type}: ${r.reason}`);
    // A cave is walked into (systems/interior.js): its scene opens in its first chamber.
    if (type === 'cave') {
      const layout = insideLayout(game);
      const way = findPath(layout.mouth, layout.chambers[0].at, { costOf: (h) => (layout.isWalkable(h) ? 1 : Infinity) }).path.slice(1);
      for (const to of way) { r = turns.perform(game, { type: 'interiorMove', to }); if (game.scene) break; }
    }
    const event = EVENTS.byId[game.scene.id];
    assert.ok(event.sites.includes(type) && event.tiers.includes('inner'), `${type}: ${event.id}`);
    assert.deepEqual(r.events[0].found, {}, 'no find table roll');
  }
});
