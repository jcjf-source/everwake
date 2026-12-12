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
const AT = hex(8, 1);
const enter = (turns, game) => turns.perform(game, { type: 'interact', at: AT });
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
  assert.equal(scriptProblem(game.progress, game.world), null);
});

test('a warden door: the ring\'s watchword opens it; any other costs you and shuts it until the land turns over', () => {
  let { game, turns } = setup('ruinsWardenDoor');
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
  game.player.position = { ...game.world.sanctuary };
  assert.ok(turns.perform(game, { type: 'return' }).ok);
  setOut(game);
  assert.deepEqual(shutDoors(game), []);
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
  assert.ok(scenePick(game).choices.every((c) => !EVENTS.byId[c.room].puzzle && !EVENTS.byId[c.room].unique));
});

test('the lore holds back: no fragment says outright what wakes the land', () => {
  for (const f of LORE) assert.ok(!/The Wake rises where we walk|It is us\./.test(f.text), f.id);
  assert.match(LORE.find((f) => f.id === 'keepersRecord').text, /has not stopped/);
  assert.match(LORE.find((f) => f.id === 'wrensLastCamp').text, /no singing/, 'two accounts that do not agree');
});

// ---------------------------------------------------------------- going deeper

test('going deeper: after a room the way on is offered; each room further costs Wake and is richer; or you leave', () => {
  const { game, turns } = setup('ruinsWalledGarden');
  assert.equal(roomsOf(game, game.world.poiAt(AT)), 2, 'ruins in the Inner Wilds: two rooms');
  enter(turns, game);
  assert.deepEqual(game.scene.delve, { depth: 1, max: 2, seen: ['ruinsWalledGarden'] });
  assert.equal(rewardTierOf(game, game.scene), 'inner');
  let r = choose(turns, game, 0);
  assert.ok(r.events.some((e) => e.type === 'deeperOffered' && e.depth === 1));
  const pick = scenePick(game);
  assert.deepEqual([pick.pool, pick.choices.length], ['rooms', DELVE.choices]);
  const rooms = pick.choices.map((c) => c.room);
  assert.ok(rooms.every((id) => EVENTS.byId[id].sites.includes('ruins') && id !== 'ruinsWalledGarden') && new Set(rooms).size === 3);
  // The pick shows each room only by what can be seen of it from here.
  const view = eventText.pickView(pick, {});
  assert.deepEqual(view.choices.map((c) => c.text), rooms.map((id) => EVENTS.byId[id].hint.replace(/\.$/, '')));
  assert.deepEqual([view.title, view.skip.text], ['Further in', 'Leave']);
  assert.equal(sceneProblem(game.scene, game), null);
  assert.equal(turns.perform(game, { type: 'wait' }).reason, 'inScene');
  // Going on: that room is the scene now, the Wake rises, and its finds are a tier richer.
  const wake = game.expedition.wake;
  r = take(turns, game, 1);
  assert.ok(r.ok, r.reason);
  assert.deepEqual(game.scene.delve, { depth: 2, max: 2, seen: ['ruinsWalledGarden', rooms[1]] });
  assert.deepEqual([game.scene.id, game.scene.stage], [rooms[1], 'choose']);
  assert.equal(game.expedition.wake, wake + DELVE.wake);
  assert.deepEqual(r.events[0].applied, [{ kind: 'room', event: rooms[1], depth: 2, wake: DELVE.wake }]);
  assert.equal(rewardTierOf(game, game.scene), 'mid');
  assert.equal(sceneEvent(game).id, rooms[1]);
  assert.equal(sceneProblem(game.scene, game), null);
  // The last room: when it is done, the scene ends (whatever its picks and fights on the way).
  for (let i = 0; i < 12 && game.scene; i++) {
    if (game.battle) winBattle(turns, game);
    else if (scenePick(game)) { assert.notEqual(scenePick(game).pool, 'rooms', 'no way on from the last room'); take(turns, game, null); }
    else choose(turns, game, sceneEvent(game).options.findIndex((o) => !o.requires));
  }
  assert.equal(game.scene, null);
  // A shrine has one room: nothing is offered.
  const s = setup('shrineBareStone', 'shrine');
  enter(s.turns, s.game);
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

test('saves: the script, a way on under way, the camp and familiarity round-trip; bad ones are refused', () => {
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
  // Play the first room through to the way on.
  for (let i = 0; i < 12 && game.scene && scenePick(game)?.pool !== 'rooms'; i++) {
    if (game.battle) winBattle(turns, game);
    else if (scenePick(game)) take(turns, game, null);
    else choose(turns, game, sceneEvent(game).options.findIndex((o) => !o.requires && o.speak === undefined));
  }
  assert.equal(scenePick(game)?.pool, 'rooms', 'the way on is up');
  const saved = JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' })));
  const back = restoreGame(saved, opts);
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.game.scene, game.scene);
  assert.deepEqual([back.game.progress.glyphs, back.game.progress.inscriptions, back.game.progress.familiar, back.game.expedition.camped],
    [game.progress.glyphs, game.progress.inscriptions, game.progress.familiar, true]);
  const bad = (change, re) => {
    const data = JSON.parse(JSON.stringify(saved));
    change(data);
    const r = restoreGame(data, opts);
    assert.equal(r.ok, false, String(re));
    assert.match(r.error, re);
  };
  bad((d) => { d.progress.glyphs = ['nope']; }, /glyphs/);
  bad((d) => { d.progress.inscriptions = [{ ring: 'sleep', q: 0, r: 0 }]; }, /inscription/);
  bad((d) => { d.progress.shut = [{ q: 0, r: 0 }]; }, /shut doors/);
  bad((d) => { d.progress.familiar = { dragon: 1 }; }, /familiarity/);
  bad((d) => { delete d.expedition.camped; }, /camp/);
  bad((d) => { d.scene.delve.depth = 9; }, /rooms/);
  bad((d) => { d.scene.pick.choices = [{ room: 'campfire' }]; }, /way on/);
  bad((d) => { delete d.scene.delve; }, /way on/);
});
