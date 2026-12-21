/**
 * The wardens' script and its doors (systems/script.js), going deeper into
 * ruins and caves (systems/sites.js), the camp (systems/camp.js), the land
 * turning over between expeditions (systems/landShift.js), and hints that
 * wait for familiarity (systems/pois.js).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { GLYPHS, GLYPH_IDS, RING_IDS, WORD_IDS, DOOR_CHOICES, DOOR_FAILURE, glyphDef } from '../src/data/glyphs.js';
import { EVENTS } from '../src/data/events.js';
import { LORE } from '../src/data/lore.js';
import { CAMP, DELVE, SHIFT } from '../src/data/expeditionTuning.js';
import {
  watchwordOf, doorChoices, ringAt, doorsToTry, learnGlyph, copyInscription, inscriptionMarks, knownGlyphs, inscriptionsOf, shutDoors, scriptProblem,
} from '../src/systems/script.js';
import { sceneEvent, scenePick, sceneProblem, rewardTierOf, roomsOf } from '../src/systems/sites.js';
import { checkCamp } from '../src/systems/camp.js';
import { turnLand, turnsOver } from '../src/systems/landShift.js';
import { poiState, isFamiliar } from '../src/systems/pois.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { createWorld } from '../src/world/world.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import { contextOptions, buttonFor, actionFor } from '../src/ui/contextActions.js';
import { scriptPage, inscriptionLine, glyphKey, describeScriptEvent } from '../src/ui/scriptText.js';
import { describeEvent } from '../src/ui/clockText.js';
import * as eventText from '../src/ui/eventText.js';
import { describePoi } from '../src/ui/poiText.js';
import { asciiGame } from './helpers/asciiMap.js';
import { leaveRooms, winBattle } from './helpers/battle.js';

const MAP = [
  'S . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . .',
];
/** A site of `type` beside the player, holding event `id`. */
function setup(id, type = 'ruins') {
  const { game, world } = asciiGame(MAP);
  world.setPoi(hex(8, 1), type, 1, 'A place');
  game.player.position = hex(7, 1);
  game.memory.observe(game.player.position, 8);
  if (id) game.changes.recordSiteEvent(hex(8, 1), id, 1);
  return { game, world, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}
import { useSite, openNextChamber, comeOut } from './helpers/interior.js';

const AT = hex(8, 1);
// (Ruins are walked into, systems/interior.js: using one is going in and on into its first room, where its scene opens.)
const enter = (turns, game) => useSite(turns, game, AT);
const choose = (turns, game, option) => turns.perform(game, { type: 'eventChoose', option });
const take = (turns, game, choice) => turns.perform(game, { type: 'eventPick', choice });
const Word = (id) => { const w = glyphDef(id).word; return w[0].toUpperCase() + w.slice(1); };

// ---------------------------------------------------------------- the script

test('the script: nine marks, a watchword of three words for each ring, fixed by the world', () => {
  assert.equal(GLYPHS.length, 9);
  assert.deepEqual([RING_IDS.length, WORD_IDS.length], [3, 6]);
  assert.equal(new Set(GLYPHS.map((g) => g.mark)).size, 9, 'every mark is its own');
  const { game } = setup();
  for (const ring of RING_IDS) {
    const w = watchwordOf(game, ring);
    assert.deepEqual([w.length, new Set(w).size, w.every((id) => WORD_IDS.includes(id))], [3, 3, true], ring);
    assert.deepEqual(watchwordOf(game, ring), w, 'the same every time');
  }
  const other = asciiGame(MAP).game;
  other.world.seedNumber = (game.world.seedNumber ?? 0) + 99;
  assert.notDeepEqual(RING_IDS.map((r) => watchwordOf(other, r)), RING_IDS.map((r) => watchwordOf(game, r)), 'another world, other words');
  assert.equal(ringAt(game.world, AT), 'outer', 'the Inner Wilds are the outer ring');
  // A door offers four different watchwords, one of them its ring's, always the same four.
  const d = doorChoices(game, AT);
  assert.deepEqual([d.ring, d.choices.length, new Set(d.choices.map(String)).size], ['outer', DOOR_CHOICES, DOOR_CHOICES]);
  assert.deepEqual(d.choices[d.answer], watchwordOf(game, 'outer'));
  assert.equal(d.choices.filter((c) => String(c) === String(watchwordOf(game, 'outer'))).length, 1);
  assert.deepEqual(doorChoices(game, AT), d);
});

test('an inscription is copied as marks, and reads better as marks are learned; the journal keeps it', () => {
  const { game, turns } = setup('shrineInscribedRing', 'shrine');
  assert.equal(scriptPage(game), null, 'nothing of the script met yet');
  enter(turns, game);
  const r = choose(turns, game, 0); // Copy the marks
  assert.ok(r.ok, r.reason);
  assert.deepEqual(inscriptionsOf(game), [{ ring: 'outer', q: 8, r: 1 }]);
  assert.deepEqual(r.events[0].applied, [{ kind: 'inscription', ring: 'outer', already: false }]);
  assert.equal(describeEvent(r.events.find((e) => e.type === 'inscriptionCopied')), 'You copy the marks into your journal');
  // Unread: four marks and no words.
  const word = watchwordOf(game, 'outer');
  const marks = (id) => glyphDef(id).mark;
  assert.equal(inscriptionLine(inscriptionMarks(game, 'outer')), `${marks('outer')} : ${word.map(marks).join(' · ')}`);
  // Learning a mark prefers one that is in an inscription already copied.
  const learned = learnGlyph(game, 5);
  assert.ok(['outer', ...word].includes(learned.glyph), 'study pays off where there is something to read');
  assert.deepEqual(knownGlyphs(game), [learned.glyph]);
  assert.equal(describeScriptEvent(learned), `You learn one of the wardens’ marks: ${marks(learned.glyph)} means “${glyphDef(learned.glyph).word}”`);
  assert.ok(inscriptionLine(inscriptionMarks(game, 'outer')).includes(`${marks(learned.glyph)} ${glyphDef(learned.glyph).word}`), 'the copy reads better now');
  const page = scriptPage(game);
  assert.equal(page.heading, 'The wardens’ marks · Marks known: 1 of 9');
  assert.equal(page.inscriptions.length, 1);
  assert.match(page.inscriptions[0], /copied at q 8, r 1$/);
  assert.equal(glyphKey([]).split(' · ').every((x) => x.endsWith('?')), true);
  // Copying the same ring's again changes nothing.
  assert.deepEqual(copyInscription(game, AT), { ring: 'outer', already: true, events: [] });
  // Every mark can be learned, and then there is nothing left.
  while (learnGlyph(game, 3)) { /* learn the rest */ }
  assert.deepEqual([...knownGlyphs(game)].sort(), [...GLYPH_IDS].sort());
  assert.equal(learnGlyph(game, 3), null);
  assert.equal(scriptProblem(game.progress, game.zoneProgress, game.world), null);
});

test('a warden door: the ring\'s watchword opens it; any other costs you and shuts it until the land turns over', () => {
  let { game, turns } = setup('ruinsWardenDoor');
  // A door only sighted (its event drawn on sight) is not on the map: what a place holds is not told before the player has been there.
  assert.deepEqual(doorsToTry(game), []);
  enter(turns, game);
  const door = doorChoices(game, AT);
  let event = sceneEvent(game);
  // The door shows its ring's mark, and offers its four watchwords in plain words.
  assert.ok(event.text.includes(glyphDef('outer').mark) && !event.text.includes('{ring}') && !event.text.includes('outer'));
  assert.deepEqual(event.options.slice(0, 4).map((o) => o.label), door.choices.map((c) => `Say: ${c.map(Word).join(', ')}`));
  assert.equal(event.options[4].label, 'Leave it be');
  // The wrong words.
  const wrong = (door.answer + 1) % DOOR_CHOICES;
  const health = game.player.health;
  let r = choose(turns, game, wrong);
  assert.ok(r.ok, r.reason);
  assert.equal(r.events[0].door, 'shut');
  assert.deepEqual([game.expedition.wake, game.player.health], [3 + DOOR_FAILURE.wake, health - DOOR_FAILURE.damage]);
  assert.deepEqual(shutDoors(game), [{ q: 8, r: 1 }]);
  assert.ok(roomsOf(game, game.world.poiAt(AT)) > 1, 'a place with more rooms');
  assert.equal(game.scene, null, 'and no way further in past a door that shut');
  // It is told, and put on the map: shut for now.
  assert.deepEqual(r.events[0].applied.at(-1), { kind: 'doorShut' });
  assert.match(eventText.describeApplied({ kind: 'doorShut' }), /marked on your map.*next expedition/);
  assert.deepEqual(doorsToTry(game), [{ q: 8, r: 1, shut: true }]);
  assert.equal(poiState(game, AT).left, 0, 'it will not hear you again this expedition');
  // Home, and out again: the same door, with the same words.
  comeOut(turns, game);
  game.player.position = { ...game.world.sanctuary };
  assert.ok(turns.perform(game, { type: 'return' }).ok);
  setOut(game);
  assert.deepEqual(shutDoors(game), [{ q: 8, r: 1 }], 'still remembered as a door tried and not opened');
  assert.equal(poiState(game, AT).left, 1, 'it can be tried again');
  assert.deepEqual(doorsToTry(game), [{ q: 8, r: 1, shut: false }], 'still on the map, no longer shut');
  assert.equal(game.changes.siteEvent(AT).id, 'ruinsWardenDoor');
  game.player.position = hex(7, 1);
  enter(turns, game);
  assert.deepEqual(doorChoices(game, AT), door);
  // Once the ring's mark is known, the door says so.
  game.progress.glyphs = ['outer'];
  assert.ok(sceneEvent(game).text.includes(`${glyphDef('outer').mark} (“outer”)`));
  // The right words: a reliquary, a technique and a mark.
  r = choose(turns, game, door.answer);
  assert.equal(r.events[0].door, 'opened');
  assert.equal(scenePick(game).pool, 'reliquary');
  r = take(turns, game, null);
  assert.ok(r.events.some((e) => e.type === 'techniqueLearned') && r.events.some((e) => e.type === 'glyphLearned'));
  assert.deepEqual(shutDoors(game), []);
  assert.deepEqual(doorsToTry(game), [], 'an opened door is off the map\'s marks');
  // An opened door stays opened: the land turning over never resets it.
  assert.equal(turnsOver(game, AT, 'ruinsWardenDoor', 7), false);
  // The door events are well formed, and a door is never a room further in.
  ({ game, turns } = setup('ruinsWalledGarden'));
  enter(turns, game);
  choose(turns, game, 0);
  openNextChamber(turns, game);
  assert.ok(!EVENTS.byId[game.scene.id].puzzle && !EVENTS.byId[game.scene.id].unique);
});

test('a warden door left be: nothing spent, the Wake unmoved, marked on the map, and there to try again', () => {
  const { game, turns } = setup('ruinsWardenDoor');
  enter(turns, game);
  const wake = game.expedition.wake;
  const explored = game.expedition.tally.explored;
  const event = sceneEvent(game);
  const leave = event.options.findIndex((o) => o.label === 'Leave it be');
  assert.equal(leave, 4);
  assert.ok(event.options[leave].outcomes.every((x) => x.effects.length === 0), 'it does not settle the Wake');
  const r = choose(turns, game, leave);
  assert.ok(r.ok, r.reason);
  assert.equal(r.events[0].door, 'left');
  assert.deepEqual(r.events[0].applied, [{ kind: 'doorLeft' }]);
  assert.match(eventText.describeApplied({ kind: 'doorLeft' }), /marked on your map.*wait/);
  assert.equal(game.scene, null);
  assert.equal(game.interior, null, 'out of the ruin');
  assert.ok(!r.events.some((e) => e.type === 'interiorWalked'), 'nothing walked');
  assert.equal(game.expedition.wake, wake);
  assert.equal(poiState(game, AT).left, 1, 'nothing spent');
  assert.deepEqual(doorsToTry(game), [{ q: 8, r: 1, shut: false }]);
  // Back in: the same door, and no insight a second time for finding it.
  game.player.position = hex(7, 1);
  enter(turns, game);
  assert.equal(game.scene?.id, 'ruinsWardenDoor');
  assert.equal(game.expedition.tally.explored, explored, 'not explored twice');
  // Opened, it is off the map.
  choose(turns, game, doorChoices(game, AT).answer);
  assert.deepEqual(doorsToTry(game), []);
});

test('the lore holds back: no fragment says outright what wakes the land', () => {
  for (const f of LORE) assert.ok(!/The Wake rises where we walk|It is us\./.test(f.text), f.id);
  assert.match(LORE.find((f) => f.id === 'keepersRecord').text, /has not stopped/);
  assert.match(LORE.find((f) => f.id === 'wrensLastCamp').text, /no singing/, 'two accounts that do not agree');
});

// ---------------------------------------------------------------- going deeper

test('going deeper: each room further in is walked to, costs Wake and is richer; the last is the heart', () => {
  const { game, turns } = setup('ruinsWalledGarden');
  assert.equal(roomsOf(game, game.world.poiAt(AT)), 2, 'ruins in the Inner Wilds: two rooms');
  enter(turns, game);
  assert.deepEqual(game.scene.delve, { depth: 1, max: 2, seen: ['ruinsWalledGarden'] });
  assert.equal(rewardTierOf(game, game.scene), 'inner');
  let r = choose(turns, game, 0);
  // The room is done: no way on is offered (it is walked), and the scene ends with the wanderer still inside.
  assert.equal(r.events.some((e) => e.type === 'deeperOffered'), false);
  assert.equal(game.scene, null);
  assert.ok(game.interior);
  // Going on: the next room is the scene, the Wake rises, and its finds are a tier richer.
  const wake = game.expedition.wake;
  r = openNextChamber(turns, game);
  assert.ok(r.ok, r.reason);
  const room = game.scene.id;
  assert.ok(EVENTS.byId[room].sites.includes('ruins') && room !== 'ruinsWalledGarden');
  assert.equal(EVENTS.byId[room].heart, true, 'the last room is a heart');
  assert.deepEqual(game.scene.delve, { depth: 2, max: 2, seen: ['ruinsWalledGarden', room] });
  assert.equal(game.scene.stage, 'choose');
  assert.equal(game.expedition.wake, wake + DELVE.wake);
  assert.deepEqual(game.expedition.tally.rooms, [room]);
  assert.equal(rewardTierOf(game, game.scene), 'mid');
  assert.equal(sceneEvent(game).id, room);
  assert.equal(sceneProblem(game.scene, game), null);
  assert.equal(turns.perform(game, { type: 'wait' }).reason, 'inScene');
  // The last room: when it is done, the scene ends (whatever its picks and fights on the way).
  for (let i = 0; i < 12 && game.scene; i++) {
    if (game.battle) winBattle(turns, game);
    else if (scenePick(game)) { assert.notEqual(scenePick(game).pool, 'rooms', 'no way on is ever offered inside'); take(turns, game, null); }
    else choose(turns, game, sceneEvent(game).options.findIndex((o) => !o.requires));
  }
  assert.equal(game.scene, null);
  assert.equal(openNextChamber(turns, game), null, 'every room opened');
  // A shrine has one room: nothing is offered, and it is not walked into.
  const s = setup('shrineBareStone', 'shrine');
  enter(s.turns, s.game);
  assert.equal(s.game.interior, null);
  assert.equal(s.game.scene.delve, undefined);
  choose(s.turns, s.game, 1);
  assert.equal(s.game.scene, null);
});

// ---------------------------------------------------------------- the camp

test('the camp: once an expedition, for Wake; one thing to do with the evening', () => {
  const { game, turns } = setup();
  const camp = () => contextOptions(game).find((o) => o.kind === 'camp');
  assert.ok(camp(), 'offered out in the wild');
  assert.equal(buttonFor(camp()).text, 'Make camp');
  assert.deepEqual(actionFor(camp()), { type: 'camp' });
  const turn = game.clock.turn;
  game.player.health = 10;
  const r = turns.perform(game, { type: 'camp' });
  assert.ok(r.ok, r.reason);
  assert.deepEqual(r.events.map((e) => e.type), ['campMade', 'wake']);
  assert.deepEqual([game.expedition.wake, game.expedition.camped, game.clock.turn], [CAMP.wake, true, turn], 'not a turn: the Wake is its price');
  assert.equal(describeEvent(r.events[0]), 'You make camp');
  assert.equal(describeEvent(r.events[1]), 'The land wakes a little (your fire)');
  assert.deepEqual(sceneEvent(game).options.map((o) => o.label), ['Rest', 'Cook a warm meal', 'Go over how you fight', 'Sit with the marks you have copied']);
  assert.equal(sceneProblem(game.scene, game), null);
  assert.ok(choose(turns, game, 0).ok);
  assert.deepEqual([game.player.health, game.scene], [10 + CAMP.heal, null]);
  // Only once; not on sanctuary ground; not while hunted.
  assert.equal(turns.perform(game, { type: 'camp' }).reason, 'camped');
  assert.equal(camp(), undefined);
  game.expedition.camped = false;
  game.player.position = { ...game.world.sanctuary };
  assert.equal(checkCamp(game).reason, 'sanctuary');
  game.player.position = hex(7, 1);
  const wolf = game.enemies.add('wolf', hex(12, 1));
  wolf.mode = 'hunting';
  assert.equal(checkCamp(game).reason, 'hunted');
  // The campfire is never met on the road.
  assert.equal(EVENTS.byId.campfire.manual, true);
});

// ---------------------------------------------------------------- the land turns over

test('the land turns over: some spent sites are new again on the next expedition; unique ones and doors never', () => {
  const { game, world } = asciiGame(MAP);
  const sites = [];
  for (let q = 3; q <= 14; q++) for (const r of [0, 2]) { world.setPoi(hex(q, r), 'ruins', 1, `Ruins ${q},${r}`); sites.push(hex(q, r)); }
  for (const h of sites) { game.changes.recordSiteEvent(h, 'ruinsWalledGarden', 1); game.changes.recordPoiUse(h, 1); }
  world.setPoi(hex(2, 3), 'camp', 1, 'Unique camp');
  game.changes.recordSiteEvent(hex(2, 3), 'campWrenHale', 1);
  game.changes.recordPoiUse(hex(2, 3), 1);
  world.setPoi(hex(4, 3), 'shrine', 1, 'Untouched shrine');
  game.changes.recordSiteEvent(hex(4, 3), 'shrineBareStone', 1);
  assert.deepEqual(turnLand(game, 1), [], 'nothing on the first expedition');
  const will = sites.filter((h) => turnsOver(game, h, 'ruinsWalledGarden', 2));
  assert.ok(will.length > 0 && will.length < sites.length, `${will.length} of ${sites.length} at ${SHIFT.chance}%`);
  const events = turnLand(game, 2);
  assert.deepEqual(events, [{ type: 'landTurned', count: will.length }]);
  for (const h of sites) {
    const turned = will.some((x) => x.q === h.q && x.r === h.r);
    assert.equal(poiState(game, h).left, turned ? 1 : 0);
    assert.equal(game.changes.siteEvent(h) === null, turned, 'its scene is forgotten, so a new one is drawn');
  }
  assert.equal(poiState(game, hex(2, 3)).left, 0, 'a unique scene is met once in a world');
  assert.equal(game.changes.siteEvent(hex(4, 3)).id, 'shrineBareStone', 'a site not spent is left alone');
  assert.match(describeEvent(events[0]), /^The land has turned over in its sleep: \d+ places you had emptied are not as you left them$/);
  assert.equal(describeEvent({ type: 'landTurned', count: 1 }), 'The land has turned over in its sleep: one place you had emptied is not as you left it');
});

// ---------------------------------------------------------------- hints

test('a kind of site reads only as its kind from afar until two of it have been opened', () => {
  const { game, turns } = setup('ruinsWalledGarden');
  assert.equal(isFamiliar(game, 'ruins'), false);
  assert.match(describePoi(poiState(game, AT)), /Broken walls on the skyline\.$/);
  enter(turns, game);
  assert.deepEqual(game.progress.familiar, { ruins: 1 });
  game.progress.familiar.ruins = SHIFT.familiar;
  assert.equal(isFamiliar(game, 'ruins'), true);
  assert.equal(isFamiliar(game, 'chest'), true, 'a chest is found underfoot: always plain');
  const other = hex(12, 2);
  game.world.setPoi(other, 'ruins', 1, 'Other ruins');
  game.changes.recordSiteEvent(other, 'ruinsCellarStair', 1);
  assert.ok(describePoi(poiState(game, other)).endsWith(EVENTS.byId.ruinsCellarStair.hint), 'now its own hint');
});

// ---------------------------------------------------------------- saves

test('saves: the script, a room further in under way, the camp and familiarity round-trip; bad ones are refused', () => {
  const R = 40;
  const world = createWorld('everwake', R);
  const opts = { radius: R, makeWorld: () => world };
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const ruins = world.pois.find((p) => p.type === 'ruins' && !EVENTS.byId[game.changes.siteEvent(p)?.id]?.unique);
  const spot = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]].map(([q, r]) => ({ q: ruins.q + q, r: ruins.r + r })).find((h) => world.isWalkable(h) && !world.poiAt(h));
  for (const e of game.enemies.list) game.enemies.kill(e);
  game.player.position = spot;
  game.memory.observe(spot, 4);
  learnGlyph(game, 1);
  copyInscription(game, ruins);
  game.expedition.camped = true;
  if (!game.changes.siteEvent(ruins)) game.changes.recordSiteEvent(ruins, 'ruinsWalledGarden', 1);
  assert.ok(turns.perform(game, { type: 'interact', at: { q: ruins.q, r: ruins.r } }).ok);
  // Into the first room, play it through, and on into the next: its scene is under way.
  openNextChamber(turns, game);
  for (let i = 0; i < 12 && game.scene; i++) {
    if (game.battle) winBattle(turns, game);
    else if (scenePick(game)) take(turns, game, null);
    else choose(turns, game, sceneEvent(game).options.findIndex((o) => !o.requires && o.speak === undefined));
  }
  assert.ok(game.interior, 'still inside');
  openNextChamber(turns, game);
  assert.equal(game.scene?.delve?.depth, 2, 'the second room is up');
  const saved = JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' })));
  const back = restoreGame(saved, opts);
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.game.scene, game.scene);
  assert.deepEqual([back.game.progress.glyphs, back.game.zoneProgress.inscriptions, back.game.progress.familiar, back.game.expedition.camped],
    [game.progress.glyphs, game.zoneProgress.inscriptions, game.progress.familiar, true]);
  const bad = (change, re) => {
    const data = JSON.parse(JSON.stringify(saved));
    change(data);
    const r = restoreGame(data, opts);
    assert.equal(r.ok, false, String(re));
    assert.match(r.error, re);
  };
  bad((d) => { d.progress.glyphs = ['nope']; }, /glyphs/);
  bad((d) => { d.zones.firstLand.progress.inscriptions = [{ ring: 'sleep', q: 0, r: 0 }]; }, /inscription/);
  bad((d) => { d.zones.firstLand.progress.shut = [{ q: 0, r: 0 }]; }, /shut doors/);
  bad((d) => { d.progress.familiar = { dragon: 1 }; }, /familiarity/);
  bad((d) => { delete d.expedition.camped; }, /camp/);
  bad((d) => { d.scene.delve.depth = 9; }, /rooms/);
});
