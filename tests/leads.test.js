import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD } from '../src/data/expeditionTuning.js';
import { hexDistance, hexEquals, hexNeighbor } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { tierOf } from '../src/world/tiers.js';
import { EVENTS } from '../src/data/events.js';
import { LORE } from '../src/data/lore.js';
import { LEAD, LEADS } from '../src/data/leads.js';
import { POI_TYPE_IDS } from '../src/data/pois.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { openScene, sceneEvent } from '../src/systems/sites.js';
import { leadAt, openLeads, placeLead, remainsOf, remainsAt, leadsProblem, REMAINS_NAME } from '../src/systems/leads.js';
import { defeat } from '../src/systems/combat.js';
import { finishExpedition, fallenShare } from '../src/systems/expedition.js';
import { ledgerTotal } from '../src/systems/ledger.js';
import { gainRelic } from '../src/systems/relics.js';
import { addItem, countOf, equip, equippedIn, unequip } from '../src/systems/inventory.js';
import { SANCTUARY_WARD } from '../src/systems/enemies.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { describeEvents } from '../src/ui/clockText.js';
import { journalText } from '../src/ui/poiText.js';
import { contextOptions, buttonFor, actionFor } from '../src/ui/contextActions.js';
import { openLeadLines } from '../src/ui/leadText.js';
import { reportSummary } from '../src/ui/expeditionText.js';
import { leaveRooms } from './helpers/battle.js';

const RADIUS = WORLD.radius;

/** All effects of an event's options, flattened. */
const effectsOf = (d) => d.options.flatMap((o) => o.outcomes.flatMap((out) => out.effects));

function setup(seed = 'everwake') {
  const world = createWorld(seed, RADIUS);
  const game = createGame(world);
  for (const e of game.enemies.list) game.enemies.kill(e);
  game.clock.turn = 5;
  return { game, world, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}

/** Stand beside the site `poi` and open event `id` there, as an interaction would. */
function openAt(game, poi, id) {
  game.player.position = [0, 1, 2, 3, 4, 5].map((d) => hexNeighbor(poi, d)).find((h) => game.world.isWalkable(h) && !game.world.poiAt(h));
  game.memory.observe(game.player.position, 3);
  openScene(game, poi, id);
}

/** Take option `i` of the scene in front of the player. */
function choose(turns, game, i) {
  const r = turns.perform(game, { type: 'eventChoose', option: i });
  assert.equal(r.ok, true, r.reason);
  return r.events;
}

/** Walk the player to a walkable hex beside `h` and wait a turn there (the lead reaction runs). */
function standBeside(turns, game, h) {
  game.player.position = [0, 1, 2, 3, 4, 5].map((d) => hexNeighbor(h, d)).find((n) => game.world.isWalkable(n) && !game.world.poiAt(n) && !game.enemies.at(n));
  return turns.perform(game, { type: 'wait' });
}

const innerCamp = (world) => world.pois.find((p) => p.type === 'camp' && tierOf(world, p) === 'inner');

test('lore runs to 10 fragments; every one but the set piece, and every lead, can be found', () => {
  assert.equal(LORE.length, 10);
  assert.deepEqual(LORE.map((d) => d.number), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(LORE.filter((d) => d.setPiece).map((d) => d.id), ['theHeart']);
  const lore = new Set();
  const leads = new Set();
  for (const d of EVENTS.list) {
    for (const e of effectsOf(d)) {
      if (e.lore) lore.add(e.lore);
      if (e.lead) leads.add(e.lead);
    }
  }
  assert.deepEqual([...lore].sort(), LORE.filter((d) => !d.setPiece).map((d) => d.id).sort());
  assert.deepEqual([...leads].sort(), LEADS.map((d) => d.id).sort());
  for (const l of LEADS) {
    const ev = EVENTS.byId[l.event];
    assert.ok(ev, `${l.id}'s event exists`);
    assert.deepEqual([...ev.sites], ['lead']);
    assert.ok(ev.tiers.includes(l.tier));
  }
  // No place on the map is a lead's site, so its events are never drawn.
  assert.ok(!POI_TYPE_IDS.includes('lead'));
  // The lore events are unique, so each turns up once a world.
  for (const id of ['campWrenHale', 'ruinsCompanyLedger', 'shrineOrderVow', 'shrineKeepersRecord', 'caveHollowMouth']) assert.equal(EVENTS.byId[id].unique, true, id);
  // A lead never leads back to itself.
  for (const l of LEADS) assert.ok(!effectsOf(EVENTS.byId[l.event]).some((e) => e.lead === l.id));
});

test('reading Wren Hale’s journal gives lore 1 and a lead whose site lies hidden in the Mid Wilds', () => {
  const { game, world, turns } = setup();
  const camp = innerCamp(world);
  openAt(game, camp, 'campWrenHale');
  const events = choose(turns, game, 0);
  const lore = events.find((e) => e.type === 'loreFound');
  assert.deepEqual({ lore: lore.lore, number: lore.number, poi: lore.poi }, { lore: 'wrenJournal', number: 1, poi: 'camp' });
  const found = events.find((e) => e.type === 'leadFound');
  assert.equal(found.lead, 'tornPage');
  assert.deepEqual(game.progress.lore, ['wrenJournal']);
  const [lead] = game.zoneProgress.leads;
  assert.equal(lead.id, 'tornPage');
  assert.equal(tierOf(world, lead.at), 'mid');
  assert.ok(world.isWalkable(lead.at) && !world.poiAt(lead.at) && !world.resourceAt(lead.at) && !world.anomalyFieldAt(lead.at));
  assert.ok(hexDistance(lead.at, world.sanctuary) > SANCTUARY_WARD);
  assert.ok(hexDistance(lead.centre, lead.at) < LEAD.radius, 'the site is well inside its circle');
  assert.equal(lead.radius, LEAD.radius);
  assert.deepEqual({ revealed: lead.revealed, done: lead.done, found: lead.found }, { revealed: false, done: false, found: 1 });
  // The readout and the journal say what happened.
  const said = describeEvents(events);
  assert.match(said, /Lore 1: Wren Hale’s journal/);
  assert.match(said, /A lead: the torn page/);
  const lines = game.journal.entries.filter((e) => e.type === 'loreFound' || e.type === 'leadFound').map(journalText);
  assert.equal(lines.length, 2, 'the pipeline kept both in the journal');
  assert.ok(lines.some((l) => l.startsWith('Lore 1, Wren Hale’s journal: Fourth week out.')));
  assert.ok(lines.some((l) => l.startsWith('A lead, from ') && l.includes('torn out')));
});

test('a lead is placed by seed, the same every time, and never twice', () => {
  for (const seed of ['everwake', 'alder', 'brine']) {
    const { game, world } = setup(seed);
    const from = innerCamp(world) ?? world.pois[0];
    const a = placeLead(game, 'tornPage', from);
    assert.deepEqual(a, placeLead(game, 'tornPage', from), seed);
    assert.ok(a, seed);
    const d = hexDistance(a.at, from);
    if (tierOf(world, a.at) === 'mid') assert.ok(d >= LEAD.distance[0], `${seed}: ${d}`);
  }
  const { game, world, turns } = setup();
  openAt(game, innerCamp(world), 'campWrenHale');
  choose(turns, game, 0);
  // Reading it again elsewhere (a save-scummed copy, say) gives nothing new.
  const before = JSON.stringify(game.zoneProgress.leads);
  const other = world.pois.find((p) => p.type === 'camp' && !hexEquals(p, innerCamp(world)));
  openAt(game, other, 'campWrenHale');
  const again = choose(turns, game, 0);
  assert.ok(!again.some((e) => e.type === 'leadFound' || e.type === 'loreFound'));
  assert.equal(JSON.stringify(game.zoneProgress.leads), before);
  assert.deepEqual(again[0].applied.filter((a) => a.kind === 'lead' || a.kind === 'lore'), [
    { kind: 'lore', lore: 'wrenJournal', already: true }, { kind: 'lead', lead: 'tornPage', placed: false, already: true },
  ]);
});

test('coming within a hex of a lead’s site reveals it and stops the walk; searching it opens its scene', () => {
  const { game, world, turns } = setup();
  openAt(game, innerCamp(world), 'campWrenHale');
  choose(turns, game, 0);
  const lead = game.zoneProgress.leads[0];
  assert.equal(contextOptions(game).some((o) => o.kind === 'searchLead'), false, 'not before it is revealed');
  const r = standBeside(turns, game, lead.at);
  const shown = r.events.find((e) => e.type === 'leadRevealed');
  assert.ok(shown);
  assert.deepEqual(r.interrupt, { reason: 'lead' });
  assert.equal(lead.revealed, true);
  assert.match(describeEvents(r.events), /You have found it: the torn page/);
  const option = contextOptions(game).find((o) => o.kind === 'searchLead');
  assert.ok(option);
  assert.equal(buttonFor(option).text, 'Search');
  const wake = game.expedition.wake;
  const s = turns.perform(game, actionFor(option));
  assert.equal(s.ok, true, s.reason);
  assert.ok(game.expedition.wake > wake, 'searching a site raises the Wake');
  assert.equal(lead.done, true);
  assert.equal(sceneEvent(game).id, 'leadTornPage');
  assert.equal(game.scene.lead, 'tornPage');
  // The scene round-trips through a save.
  const restored = restoreGame(serializeGame(game), { radius: RADIUS });
  assert.equal(restored.ok, true, restored.error);
  assert.equal(restored.game.scene.lead, 'tornPage');
  const events = choose(turns, game, 0);
  assert.ok(events.some((e) => e.type === 'loreFound' && e.lore === 'tornPage' && e.poi === 'lead'));
  assert.ok(events.some((e) => e.type === 'blueprintLearned'));
  assert.equal(game.scene, null);
  assert.deepEqual(openLeads(game), []);
  // Done: no second search.
  assert.equal(turns.perform(game, { type: 'searchLead', at: lead.at }).reason, 'noLead');
});

test('a chain of leads: the cache gives the next lead, deep in', () => {
  const { game, world, turns } = setup();
  const ruins = world.pois.find((p) => p.type === 'ruins' && tierOf(world, p) === 'mid');
  openAt(game, ruins, 'ruinsCompanyLedger');
  choose(turns, game, 0);
  leaveRooms(turns, game); // the ruins go on; the lead is elsewhere
  const cache = leadAt(game, game.zoneProgress.leads[0].at);
  assert.equal(cache.id, 'companyCache');
  assert.equal(tierOf(world, cache.at), 'deep');
  standBeside(turns, game, cache.at);
  assert.equal(turns.perform(game, { type: 'searchLead', at: cache.at }).ok, true);
  const events = choose(turns, game, 0); // lore, a reliquary pick, then (after the pick) the next lead
  assert.ok(events.some((e) => e.type === 'loreFound' && e.lore === 'cacheManifest'));
  const picked = turns.perform(game, { type: 'eventPick', choice: null });
  assert.equal(picked.ok, true, picked.reason);
  assert.ok(picked.events.some((e) => e.type === 'leadFound' && e.lead === 'captainsWreck'));
  assert.deepEqual(openLeads(game).map((l) => l.id), ['captainsWreck']);
});

test('lore counts as knowledge for event requirements', async () => {
  const { eventContextOf } = await import('../src/systems/events.js');
  const { game } = setup();
  game.progress.lore = ['orderVow'];
  assert.ok(eventContextOf(game).knowledge.includes('orderVow'));
});

test('the first unprotected ring leaves recoverable gear after a fatal storm', () => {
  const { game, world, turns } = setup();
  const at = world.cells.find((h) => hexDistance(h, world.sanctuary) === SANCTUARY_WARD && world.isWalkable(h) && !world.poiAt(h));
  game.player.position = at;
  game.player.health = 1;
  game.expedition.wakestorm = { left: 1, struck: false };
  const weapon = game.player.inventory.equipped.weapon;
  assert.ok(weapon);
  turns.perform(game, { type: 'wait' });
  assert.equal(remainsAt(game, at)[0].equipped.weapon, weapon);
  const saved = restoreGame(serializeGame(game), { radius: RADIUS });
  assert.ok(saved.ok, saved.error);
  assert.equal(remainsAt(saved.game, at)[0].equipped.weapon, weapon);
});

test('a defeat leaves the pack and relics as remains; the next expedition can take them back', () => {
  const { game, world, turns } = setup();
  const fell = world.pois.find((p) => tierOf(world, p) === 'mid');
  const at = [0, 1, 2, 3, 4, 5].map((d) => hexNeighbor(fell, d)).find((h) => world.isWalkable(h) && !world.poiAt(h));
  game.player.position = at;
  addItem(game.player.inventory, 'stone', 3);
  gainRelic(game, 'hollowCoin');
  const carried = { ...game.player.inventory.items };
  const worn = { ...game.player.inventory.equipped };
  // The pouch is not left.
  finishExpedition(game, defeat(game, null));
  assert.equal(remainsOf(game).length, 1);
  const r = remainsOf(game)[0];
  assert.ok(hexEquals(r.at, at));
  assert.deepEqual(r.relics, ['hollowCoin']);
  assert.deepEqual(r.items, Object.fromEntries(Object.entries(carried).filter(([, n]) => n > 0)));
  assert.deepEqual(r.equipped, Object.fromEntries(Object.entries(worn).filter(([, id]) => id)));
  assert.equal(r.expedition, 1);
  assert.deepEqual(openLeadLines([], [r], world.sanctuary).map((l) => l.title), ['Your remains']);
  // Kept in the save between expeditions.
  const saved = restoreGame(serializeGame(game), { radius: RADIUS });
  assert.equal(saved.ok, true, saved.error);
  assert.deepEqual(saved.game.zoneProgress.remains, [r]);

  assert.equal(setOut(game).ok, true);
  assert.equal(game.player.relics.length, 0);
  game.clock.turn += 1;
  // Not from afar.
  assert.equal(turns.perform(game, { type: 'recoverRemains', at }).reason, 'tooFar');
  game.player.position = [0, 1, 2, 3, 4, 5].map((d) => hexNeighbor(at, d)).find((h) => world.isWalkable(h) && !world.poiAt(h) && !hexEquals(h, at));
  const option = contextOptions(game).find((o) => o.kind === 'recoverRemains');
  assert.ok(option);
  assert.equal(buttonFor(option).where, 'your remains');
  const stones = game.player.inventory.items.stone ?? 0;
  const res = turns.perform(game, actionFor(option));
  assert.equal(res.ok, true, res.reason);
  const back = res.events.find((e) => e.type === 'remainsRecovered');
  assert.equal(back.name, REMAINS_NAME);
  assert.deepEqual(back.relics, ['hollowCoin']);
  assert.equal(game.player.relics[0].id, 'hollowCoin');
  assert.equal(game.player.inventory.items.stone, stones + carried.stone);
  for (const [slot, id] of Object.entries(worn)) if (id) {
    assert.equal(equippedIn(game.player.inventory, slot), id);
    assert.equal(countOf(game.player.inventory, id), 0);
    assert.equal(back.items[id], undefined);
  }
  assert.deepEqual(remainsOf(game), []);
  const readout = describeEvents(res.events);
  assert.match(readout, /You take back what you lost/);
  assert.doesNotMatch(readout, /rations|healing potion/);
  assert.equal(countOf(game.player.inventory, 'rations'), carried.rations);
  assert.equal(countOf(game.player.inventory, 'healingPotion'), carried.healingPotion);
  assert.match(readout, /3 stone\b/);
  assert.equal(journalText({ ...back, turn: 1 }), 'Took back the pack and relics left where you fell');
});

test('if two graves are in reach, the buttons name and recover the right one', () => {
  const { game, world, turns } = setup();
  const here = world.pois.find((h) => tierOf(world, h) === 'mid' && world.isWalkable(hexNeighbor(h, 0)));
  const east = hexNeighbor(here, 0);
  for (const at of [here, east]) {
    game.player.position = { q: at.q, r: at.r };
    finishExpedition(game, defeat(game, null));
    assert.ok(setOut(game).ok);
  }
  game.player.position = { q: here.q, r: here.r };
  const choices = contextOptions(game).filter((o) => o.kind === 'recoverRemains');
  assert.deepEqual(choices.map((o) => buttonFor(o).where), ['here', 'east']);
  assert.match(buttonFor(choices[1]).label, /to the east/);
  assert.ok(turns.perform(game, actionFor(choices[1])).ok);
  assert.equal(remainsAt(game, east).length, 0);
  assert.equal(remainsAt(game, here).length, 1);
});

test('repeated deaths replace the starting kit once and preserve extra loot after gear swaps', () => {
  const { game, world, turns } = setup();
  const at = world.pois.find((p) => tierOf(world, p) === 'mid');
  addItem(game.player.inventory, 'huntingKnife', 1);
  addItem(game.player.inventory, 'ringMail', 1);
  equip(game.player.inventory, 'ringMail');
  for (let i = 0; i < 5; i++) {
    game.player.position = at;
    finishExpedition(game, defeat(game, null));
    assert.ok(setOut(game).ok);
    const inv = game.player.inventory;
    unequip(inv, 'weapon');
    game.player.position = at;
    const result = turns.perform(game, { type: 'recoverRemains', at });
    assert.ok(result.ok, result.reason);
    assert.equal(countOf(inv, 'huntingKnife'), 2, 'replacement plus one looted knife');
    assert.equal(countOf(inv, 'paddedJerkin'), 0);
    assert.equal(inv.equipped.armor, 'paddedJerkin');
    assert.equal(countOf(inv, 'ringMail'), 1);
  }
});

test('every set of remains is kept: a newer fall, a fall in the ward and a fall with nothing to leave all leave older ones be', () => {
  const { game, world, turns } = setup();
  const beside = (p) => [0, 1, 2, 3, 4, 5].map((d) => hexNeighbor(p, d)).find((h) => world.isWalkable(h) && !world.poiAt(h));
  const far = beside(world.pois.find((p) => tierOf(world, p) === 'mid'));
  game.player.position = far;
  addItem(game.player.inventory, 'stone', 2);
  gainRelic(game, 'hollowCoin');
  finishExpedition(game, defeat(game, null));
  const first = remainsOf(game)[0];
  assert.ok(first);
  // A second fall, somewhere else (on the way back, say): both sets lie where they fell.
  setOut(game);
  const other = beside(world.pois.find((p) => tierOf(world, p) === 'deep'));
  game.player.position = other;
  finishExpedition(game, defeat(game, null));
  assert.deepEqual(remainsOf(game).map((r) => [r.at, r.expedition]), [[far, 1], [other, 2]]);
  assert.deepEqual(remainsOf(game)[0], first, 'the older set is untouched');
  // A fall in the ward leaves none, and takes none away.
  setOut(game);
  game.player.position = hexNeighbor(world.sanctuary, 0);
  finishExpedition(game, defeat(game, null));
  assert.equal(remainsOf(game).length, 2, 'in the ward');
  // Nor does a fall with nothing to leave.
  setOut(game);
  game.player.inventory.items = {};
  game.player.inventory.equipped = {};
  game.player.position = far;
  finishExpedition(game, defeat(game, null));
  assert.equal(remainsOf(game).length, 2, 'nothing to leave');
  // A fall on a hex that already holds remains: a second set there, and one Take back takes both.
  setOut(game);
  addItem(game.player.inventory, 'wood', 1);
  game.player.position = far;
  finishExpedition(game, defeat(game, null));
  assert.equal(remainsOf(game).length, 3);
  assert.equal(remainsAt(game, far).length, 2);
  // The sanctuary lists them newest first, and says they wait.
  const lines = openLeadLines([], remainsOf(game), world.sanctuary);
  assert.equal(lines.length, 3);
  assert.match(lines[0].text, /^Where you last fell, .* They wait until you take them back\.$/);
  assert.match(lines[2].text, /^Where you fell on expedition 1, /);
  // Kept in the save.
  const saved = restoreGame(serializeGame(game), { radius: RADIUS });
  assert.equal(saved.ok, true, saved.error);
  assert.deepEqual(saved.game.zoneProgress.remains, remainsOf(game));

  assert.equal(setOut(game).ok, true);
  game.clock.turn += 1;
  game.player.position = [0, 1, 2, 3, 4, 5].map((d) => hexNeighbor(far, d)).find((h) => world.isWalkable(h) && !world.poiAt(h));
  assert.deepEqual(contextOptions(game).filter((o) => o.kind === 'recoverRemains').map((o) => o.o.at), [far], 'one button for the hex');
  const res = turns.perform(game, { type: 'recoverRemains', at: far });
  assert.equal(res.ok, true, res.reason);
  assert.equal(res.events.filter((e) => e.type === 'remainsRecovered').length, 2);
  assert.equal(countOf(game.player.inventory, 'huntingKnife'), 0);
  assert.equal(countOf(game.player.inventory, 'paddedJerkin'), 0);
  assert.equal(game.player.relics[0].id, 'hollowCoin', 'the first fall’s relic, after four more falls');
  assert.deepEqual(remainsOf(game).map((r) => r.at), [other], 'the set elsewhere still waits');
  assert.equal(turns.perform(game, { type: 'recoverRemains', at: far }).reason, 'noRemains');
});

test('a defeat banks nothing of its own: all its insight lies with the remains, and is safe once they are taken back', () => {
  assert.deepEqual(fallenShare(37), { banked: 0, left: 37 });
  assert.deepEqual(fallenShare(37, 10), { banked: 10, left: 27 });
  assert.deepEqual(fallenShare(37, 50), { banked: 37, left: 0 });
  assert.deepEqual(fallenShare(0), { banked: 0, left: 0 });
  const { game, world, turns } = setup();
  const at = world.pois.find((p) => tierOf(world, p) === 'mid');
  game.player.position = at;
  game.expedition.tally.places = 7;
  const rep = finishExpedition(game, defeat(game, null));
  const earned = rep.insight.total;
  assert.ok(earned >= 7, String(earned));
  assert.deepEqual([rep.insight.banked, rep.insight.secured, rep.insight.left, rep.insight.lost, rep.insight.recovered], [0, 0, earned, 0, 0]);
  assert.equal(game.progress.insight, 0);
  assert.equal(ledgerTotal(game), 0, 'the ledger counts only what was banked');
  assert.equal(rep.ledger.after, 0);
  assert.equal(remainsOf(game)[0].insight, earned);
  assert.match(openLeadLines([], remainsOf(game), world.sanctuary)[0].text, new RegExp(`with ${earned} insight\\.`));
  assert.ok(reportSummary(rep).includes(`Your insight lies with your remains (${earned}); reach them and it comes home.`), reportSummary(rep));

  // A fall on the way back to them costs nothing they held: they wait.
  assert.equal(setOut(game).ok, true);
  game.expedition.tally.places = 2;
  const short = world.pois.find((p) => tierOf(world, p) === 'inner' && hexDistance(p, world.sanctuary) > SANCTUARY_WARD + 2);
  game.player.position = short;
  const second = finishExpedition(game, defeat(game, null));
  assert.deepEqual(remainsOf(game).map((r) => r.insight), [earned, second.insight.left]);

  // Taken back on the next expedition: banked when it ends, and whole even if it ends in another fall.
  assert.equal(setOut(game).ok, true);
  game.clock.turn += 1;
  game.player.position = [0, 1, 2, 3, 4, 5].map((d) => hexNeighbor(at, d)).find((h) => world.isWalkable(h) && !world.poiAt(h));
  const res = turns.perform(game, { type: 'recoverRemains', at });
  assert.equal(res.ok, true, res.reason);
  const back = res.events.find((e) => e.type === 'remainsRecovered');
  assert.equal(back.insight, earned);
  assert.match(describeEvents(res.events), new RegExp(`${earned} insight comes back to you, safe now`));
  assert.match(journalText({ ...back, turn: 1 }), new RegExp(`and ${earned} insight$`));
  assert.equal(game.expedition.tally.recovered, earned);
  const saved = restoreGame(serializeGame(game), { radius: RADIUS });
  assert.equal(saved.ok, true, saved.error);
  assert.equal(saved.game.expedition.tally.recovered, earned);
  game.player.position = world.pois.find((p) => tierOf(world, p) === 'deep');
  const again = finishExpedition(game, defeat(game, null));
  assert.deepEqual([again.insight.banked, again.insight.recovered], [earned, earned], 'what was taken back is banked; this fall’s own insight is with the new remains');
  assert.equal(game.progress.insight, earned);
  assert.equal(ledgerTotal(game), earned, 'all of the first expedition’s insight is in the ledger now');
  assert.match(reportSummary(again), new RegExp(`Your old remains gave back ${earned} insight`));

  // Remains with nothing in the pack still hold the insight.
  assert.equal(setOut(game).ok, true);
  game.player.inventory.items = {};
  game.player.inventory.equipped = {};
  game.expedition.tally.places = 1;
  game.player.position = [0, 1, 2, 3, 4, 5].map((d) => hexNeighbor(at, d)).find((h) => world.isWalkable(h) && !world.poiAt(h));
  const fourth = finishExpedition(game, defeat(game, null));
  assert.ok(fourth.insight.left > 0);
  const bare = remainsOf(game).at(-1);
  assert.deepEqual([bare.items, bare.insight], [{}, fourth.insight.left]);
  assert.match(openLeadLines([], [bare], world.sanctuary)[0].text, /: \d+ insight is still there\./);

  // A fall in the ward leaves no remains: the insight is lost.
  const before = remainsOf(game).length;
  assert.equal(setOut(game).ok, true);
  game.expedition.tally.places = 2;
  game.player.position = hexNeighbor(world.sanctuary, 0);
  const ward = finishExpedition(game, defeat(game, null));
  assert.equal(remainsOf(game).length, before);
  assert.deepEqual([ward.insight.banked, ward.insight.left, ward.insight.lost], [0, 0, ward.insight.total]);
  assert.match(reportSummary(ward), /Your insight \(\d+\) is lost with your pack/);
});

test('leads and lore are kept through death', () => {
  const { game, world, turns } = setup();
  openAt(game, innerCamp(world), 'campWrenHale');
  choose(turns, game, 0);
  finishExpedition(game, defeat(game, null));
  setOut(game);
  assert.deepEqual(game.progress.lore, ['wrenJournal']);
  assert.deepEqual(openLeads(game).map((l) => l.id), ['tornPage']);
  const lines = openLeadLines(game.zoneProgress.leads, [], world.sanctuary);
  assert.equal(lines[0].title, 'The torn page');
  assert.match(lines[0].text, /The search circle is \d+ hexes /);
});

test('damaged lore, leads and remains are refused by the save checks', () => {
  const { game, world, turns } = setup();
  openAt(game, innerCamp(world), 'campWrenHale');
  choose(turns, game, 0);
  const good = serializeGame(game);
  assert.equal(restoreGame(good, { radius: RADIUS }).ok, true);
  const bad = (change, why) => {
    const data = JSON.parse(JSON.stringify(good));
    change(data.zones.firstLand.progress, data.progress);
    const r = restoreGame(data, { radius: RADIUS });
    assert.equal(r.ok, false, why);
    return r.error;
  };
  bad((_, p) => { p.lore.push('wrenJournal'); }, 'lore twice');
  bad((_, p) => { p.lore.push('theHeart'); }, 'the set piece');
  bad((_, p) => { p.lore = null; }, 'no lore list');
  bad((p) => { p.leads[0].id = 'nowhere'; }, 'unknown lead');
  bad((p) => { p.leads.push({ ...p.leads[0] }); }, 'lead twice');
  bad((p) => { p.leads[0].at = { q: 999, r: 0 }; }, 'site off the map');
  bad((p) => { p.leads[0].centre = { q: p.leads[0].at.q + LEAD.radius, r: p.leads[0].at.r }; }, 'circle too far from its site');
  bad((p) => { p.leads[0].done = true; }, 'done but not revealed');
  bad((p) => { p.remains = [{ at: { q: 0, r: 0 }, items: { nonsense: 1 }, equipped: {}, relics: [], insight: 0, expedition: 1 }]; }, 'bad items');
  bad((p) => { p.remains = [{ at: { q: 0, r: 0 }, items: {}, equipped: { weapon: 'ringMail' }, relics: [], insight: 0, expedition: 1 }]; }, 'gear in the wrong slot');
  bad((p) => { p.remains = [{ at: { q: 0, r: 0 }, items: {}, equipped: {}, relics: ['nope'], insight: 0, expedition: 1 }]; }, 'bad relic');
  for (const insight of [undefined, -1, 1.5, '3']) bad((p) => { p.remains = [{ at: { ...p.leads[0].at }, items: {}, equipped: {}, relics: [], insight, expedition: 1 }]; }, `insight ${insight}`);
  // The remains are a list (every set is kept): one set alone, or none at all, is refused.
  bad((p) => { p.remains = null; }, 'no remains list');
  bad((p) => { p.remains = { at: { q: 0, r: 0 }, items: {}, equipped: {}, relics: [], insight: 0, expedition: 1 }; }, 'a set that is not in a list');
  const ok = { at: { q: 0, r: 0 }, items: {}, equipped: {}, relics: [], insight: 3, expedition: 1 };
  assert.equal(leadsProblem({ lore: [] }, { leads: [], remains: [] }, world), null);
  assert.equal(leadsProblem({ lore: [] }, { leads: [], remains: [ok, { ...ok, expedition: 2 }] }, world), null, 'two sets, on one hex');
  // A scene saved at a lead that is not done is refused.
  const lead = game.zoneProgress.leads[0];
  lead.revealed = true;
  lead.done = true;
  game.player.position = [0, 1, 2, 3, 4, 5].map((d) => hexNeighbor(lead.at, d)).find((h) => world.isWalkable(h));
  game.scene = { at: { ...lead.at }, lead: 'tornPage', id: 'leadTornPage', step: 0, stage: 'choose', after: null, pick: null };
  const scene = serializeGame(game);
  assert.equal(restoreGame(scene, { radius: RADIUS }).ok, true);
  scene.zones.firstLand.progress.leads[0].done = false;
  assert.equal(restoreGame(scene, { radius: RADIUS }).ok, false);
  const wrong = serializeGame(game);
  wrong.scene.id = 'leadCompanyCache';
  assert.equal(restoreGame(wrong, { radius: RADIUS }).ok, false);
});
