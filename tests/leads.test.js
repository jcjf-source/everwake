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
import { leadAt, openLeads, placeLead, remainsOf, leadsProblem, REMAINS_NAME } from '../src/systems/leads.js';
import { defeat } from '../src/systems/combat.js';
import { finishExpedition, fallenShare } from '../src/systems/expedition.js';
import { ledgerTotal } from '../src/systems/ledger.js';
import { gainRelic } from '../src/systems/relics.js';
import { addItem, equippedIn } from '../src/systems/inventory.js';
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
  const [lead] = game.progress.leads;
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
  const before = JSON.stringify(game.progress.leads);
  const other = world.pois.find((p) => p.type === 'camp' && !hexEquals(p, innerCamp(world)));
  openAt(game, other, 'campWrenHale');
  const again = choose(turns, game, 0);
  assert.ok(!again.some((e) => e.type === 'leadFound' || e.type === 'loreFound'));
  assert.equal(JSON.stringify(game.progress.leads), before);
  assert.deepEqual(again[0].applied.filter((a) => a.kind === 'lead' || a.kind === 'lore'), [
    { kind: 'lore', lore: 'wrenJournal', already: true }, { kind: 'lead', lead: 'tornPage', placed: false, already: true },
  ]);
});

test('coming within a hex of a lead’s site reveals it and stops the walk; searching it opens its scene', () => {
  const { game, world, turns } = setup();
  openAt(game, innerCamp(world), 'campWrenHale');
  choose(turns, game, 0);
  const lead = game.progress.leads[0];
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
  const cache = leadAt(game, game.progress.leads[0].at);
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
  const r = remainsOf(game);
  assert.ok(hexEquals(r.at, at));
  assert.deepEqual(r.relics, ['hollowCoin']);
  assert.deepEqual(r.items, Object.fromEntries(Object.entries(carried).filter(([, n]) => n > 0)));
  assert.deepEqual(r.equipped, Object.fromEntries(Object.entries(worn).filter(([, id]) => id)));
  assert.equal(r.expedition, 1);
  assert.deepEqual(openLeadLines([], r, world.sanctuary).map((l) => l.title), ['Your remains']);
  // Kept in the save between expeditions.
  const saved = restoreGame(serializeGame(game), { radius: RADIUS });
  assert.equal(saved.ok, true, saved.error);
  assert.deepEqual(saved.game.progress.remains, r);

  assert.equal(setOut(game).ok, true);
  assert.equal(game.player.relics.length, 0);
  game.clock.turn += 1;
  // Not from afar.
  assert.equal(turns.perform(game, { type: 'recoverRemains', at }).reason, 'tooFar');
  game.player.position = [0, 1, 2, 3, 4, 5].map((d) => hexNeighbor(at, d)).find((h) => world.isWalkable(h) && !world.poiAt(h) && !hexEquals(h, at));
  const option = contextOptions(game).find((o) => o.kind === 'recoverRemains');
  assert.ok(option);
  const stones = game.player.inventory.items.stone ?? 0;
  const res = turns.perform(game, actionFor(option));
  assert.equal(res.ok, true, res.reason);
  const back = res.events.find((e) => e.type === 'remainsRecovered');
  assert.equal(back.name, REMAINS_NAME);
  assert.deepEqual(back.relics, ['hollowCoin']);
  assert.equal(game.player.relics[0].id, 'hollowCoin');
  assert.equal(game.player.inventory.items.stone, stones + carried.stone);
  for (const [slot, id] of Object.entries(worn)) if (id) assert.equal(equippedIn(game.player.inventory, slot), id, 'worn again (the kit’s spare is carried)');
  assert.equal(remainsOf(game), null);
  assert.match(describeEvents(res.events), /You take back what you lost/);
  assert.equal(journalText({ ...back, turn: 1 }), 'Took back the pack and relics left where you fell');
});

test('newer remains replace older ones; nothing to leave, or a fall in the ward, leaves none', () => {
  const { game, world } = setup();
  const far = world.pois.find((p) => tierOf(world, p) === 'mid');
  game.player.position = far;
  finishExpedition(game, defeat(game, null));
  const first = remainsOf(game);
  assert.ok(first);
  setOut(game);
  const other = world.pois.find((p) => tierOf(world, p) === 'deep');
  game.player.position = other;
  finishExpedition(game, defeat(game, null));
  assert.ok(hexEquals(remainsOf(game).at, other));
  assert.equal(remainsOf(game).expedition, 2);
  setOut(game);
  game.player.position = hexNeighbor(world.sanctuary, 0);
  finishExpedition(game, defeat(game, null));
  assert.equal(remainsOf(game), null, 'in the ward');
  setOut(game);
  game.player.inventory.items = {};
  game.player.inventory.equipped = {};
  game.player.position = far;
  finishExpedition(game, defeat(game, null));
  assert.equal(remainsOf(game), null, 'nothing to leave');
});

test('a defeat banks half its insight and leaves the rest with the remains, banked again when they are taken back', () => {
  assert.deepEqual(fallenShare(37), { banked: 18, left: 19 });
  assert.deepEqual(fallenShare(0), { banked: 0, left: 0 });
  const { game, world, turns } = setup();
  const at = world.pois.find((p) => tierOf(world, p) === 'mid');
  game.player.position = at;
  game.expedition.tally.places = 7;
  const rep = finishExpedition(game, defeat(game, null));
  const earned = rep.insight.total;
  assert.ok(earned >= 7, String(earned));
  const { banked, left } = fallenShare(earned);
  assert.deepEqual([rep.insight.banked, rep.insight.left, rep.insight.lost, rep.insight.recovered], [banked, left, 0, 0]);
  assert.equal(game.progress.insight, banked);
  assert.equal(ledgerTotal(game), banked, 'the ledger counts only what was banked');
  assert.equal(rep.ledger.after, banked);
  assert.equal(remainsOf(game).insight, left);
  assert.match(openLeadLines([], remainsOf(game), world.sanctuary)[0].text, new RegExp(`with ${left} insight\\.$`));
  assert.ok(reportSummary(rep).includes(`Half your insight lies with your remains (${left})`), reportSummary(rep));

  // Taken back on the next expedition: banked when it ends, and whole even if it ends in another fall.
  assert.equal(setOut(game).ok, true);
  game.clock.turn += 1;
  game.player.position = [0, 1, 2, 3, 4, 5].map((d) => hexNeighbor(at, d)).find((h) => world.isWalkable(h) && !world.poiAt(h));
  const res = turns.perform(game, { type: 'recoverRemains', at });
  assert.equal(res.ok, true, res.reason);
  const back = res.events.find((e) => e.type === 'remainsRecovered');
  assert.equal(back.insight, left);
  assert.match(describeEvents(res.events), new RegExp(`${left} insight comes back to you`));
  assert.match(journalText({ ...back, turn: 1 }), new RegExp(`and ${left} insight$`));
  assert.equal(game.expedition.tally.recovered, left);
  const saved = restoreGame(serializeGame(game), { radius: RADIUS });
  assert.equal(saved.ok, true, saved.error);
  assert.equal(saved.game.expedition.tally.recovered, left);
  game.player.position = world.pois.find((p) => tierOf(world, p) === 'deep');
  const again = finishExpedition(game, defeat(game, null));
  const own = fallenShare(again.insight.total).banked; // this expedition's own half (the recovering turn may have found places)
  assert.deepEqual([again.insight.banked, again.insight.recovered], [own + left, left]);
  assert.equal(game.progress.insight, earned + own);
  assert.equal(ledgerTotal(game), earned + own, 'all of the first expedition’s insight is in the ledger now');
  assert.match(reportSummary(again), new RegExp(`Your old remains gave back ${left} insight`));

  // Newer remains replace older ones, and the insight they held is lost with them.
  assert.equal(setOut(game).ok, true);
  game.expedition.tally.places = 2;
  game.player.position = at;
  const third = finishExpedition(game, defeat(game, null));
  assert.equal(remainsOf(game).insight, third.insight.left);
  assert.equal(setOut(game).ok, true);
  game.player.inventory.items = {};
  game.player.inventory.equipped = {};
  game.expedition.tally.places = 1;
  game.player.position = world.pois.find((p) => tierOf(world, p) === 'deep');
  const fourth = finishExpedition(game, defeat(game, null));
  assert.ok(fourth.insight.left > 0);
  assert.deepEqual(remainsOf(game).items, {}, 'remains with nothing in the pack still hold the insight');
  assert.equal(remainsOf(game).insight, fourth.insight.left);
  assert.match(openLeadLines([], remainsOf(game), world.sanctuary)[0].text, /: \d+ insight is still there\.$/);

  // A fall in the ward leaves no remains: the unbanked half is lost.
  assert.equal(setOut(game).ok, true);
  game.expedition.tally.places = 2;
  game.player.position = hexNeighbor(world.sanctuary, 0);
  const ward = finishExpedition(game, defeat(game, null));
  assert.equal(remainsOf(game), null);
  assert.deepEqual([ward.insight.banked, ward.insight.left, ward.insight.lost], [fallenShare(ward.insight.total).banked, 0, fallenShare(ward.insight.total).left]);
  assert.match(reportSummary(ward), /Half your insight \(\d+\) is lost with your pack/);
});

test('leads and lore are kept through death', () => {
  const { game, world, turns } = setup();
  openAt(game, innerCamp(world), 'campWrenHale');
  choose(turns, game, 0);
  finishExpedition(game, defeat(game, null));
  setOut(game);
  assert.deepEqual(game.progress.lore, ['wrenJournal']);
  assert.deepEqual(openLeads(game).map((l) => l.id), ['tornPage']);
  const lines = openLeadLines(game.progress.leads, null, world.sanctuary);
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
    change(data.progress);
    const r = restoreGame(data, { radius: RADIUS });
    assert.equal(r.ok, false, why);
    return r.error;
  };
  bad((p) => { p.lore.push('wrenJournal'); }, 'lore twice');
  bad((p) => { p.lore.push('theHeart'); }, 'the set piece');
  bad((p) => { p.lore = null; }, 'no lore list');
  bad((p) => { p.leads[0].id = 'nowhere'; }, 'unknown lead');
  bad((p) => { p.leads.push({ ...p.leads[0] }); }, 'lead twice');
  bad((p) => { p.leads[0].at = { q: 999, r: 0 }; }, 'site off the map');
  bad((p) => { p.leads[0].centre = { q: p.leads[0].at.q + LEAD.radius, r: p.leads[0].at.r }; }, 'circle too far from its site');
  bad((p) => { p.leads[0].done = true; }, 'done but not revealed');
  bad((p) => { p.remains = { at: { q: 0, r: 0 }, items: { nonsense: 1 }, equipped: {}, relics: [], expedition: 1 }; }, 'bad items');
  bad((p) => { p.remains = { at: { q: 0, r: 0 }, items: {}, equipped: { weapon: 'ringMail' }, relics: [], expedition: 1 }; }, 'gear in the wrong slot');
  bad((p) => { p.remains = { at: { q: 0, r: 0 }, items: {}, equipped: {}, relics: ['nope'], expedition: 1 }; }, 'bad relic');
  for (const insight of [undefined, -1, 1.5, '3']) bad((p) => { p.remains = { at: { ...p.leads[0].at }, items: {}, equipped: {}, relics: [], insight, expedition: 1 }; }, `insight ${insight}`);
  assert.equal(leadsProblem({ lore: [], leads: [], remains: null }, world), null);
  // A scene saved at a lead that is not done is refused.
  const lead = game.progress.leads[0];
  lead.revealed = true;
  lead.done = true;
  game.player.position = [0, 1, 2, 3, 4, 5].map((d) => hexNeighbor(lead.at, d)).find((h) => world.isWalkable(h));
  game.scene = { at: { ...lead.at }, lead: 'tornPage', id: 'leadTornPage', step: 0, stage: 'choose', after: null, pick: null };
  const scene = serializeGame(game);
  assert.equal(restoreGame(scene, { radius: RADIUS }).ok, true);
  scene.progress.leads[0].done = false;
  assert.equal(restoreGame(scene, { radius: RADIUS }).ok, false);
  const wrong = serializeGame(game);
  wrong.scene.id = 'leadCompanyCache';
  assert.equal(restoreGame(wrong, { radius: RADIUS }).ok, false);
});
