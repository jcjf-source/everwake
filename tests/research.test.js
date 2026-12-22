import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD } from '../src/data/expeditionTuning.js';
import { asciiGame } from './helpers/asciiMap.js';
import { hex } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { createTurnSystem, createGame } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { PROJECTS, PROJECT_IDS, TOOLS, TOOL_IDS, SAMPLES, GATED } from '../src/data/research.js';
import { ITEMS } from '../src/data/items.js';
import { EVENTS } from '../src/data/events.js';
import { REWARD_POOLS } from '../src/data/rewards.js';
import { toolsOf, hasTool, groundOf, researchEffect, isGated } from '../src/systems/tools.js';
import { checkResearch, doResearch, needsOf, studiesOf, checkStudy, study, researchView, researchProblem } from '../src/systems/research.js';
import { stepWake, stepContext, WAKE_UNITS } from '../src/systems/wake.js';
import { planRoute } from '../src/systems/movement.js';
import { relicSlotsOf, relicsProblem, isRelicKnown } from '../src/systems/relics.js';
import { isStudied } from '../src/systems/anomalies.js';
import { rewardTierOf } from '../src/systems/sites.js';
import { addItems, countOf } from '../src/systems/inventory.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { projectRow, studyRow, describeResearchEvent, describeResearchRefused, describeTools } from '../src/ui/researchText.js';
import { describeSelection } from '../src/ui/hud.js';
import { describeNeed } from '../src/ui/eventText.js';
import { detectRangeOf } from '../src/systems/bands.js';
import { tierOf } from '../src/world/tiers.js';

const MAP = [
  'S . . W W W . . .',
  '. . . W W W . . .',
  '. . . M M M . . .',
];

function setup() {
  const { game, world } = asciiGame(MAP);
  for (const e of game.enemies.list) game.enemies.kill(e);
  return { game, world, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}

/** Between expeditions, with `items` in the pack. */
function atHome(game, items = {}) {
  game.expedition.status = 'ended';
  game.player.inventory.items = {};
  addItems(game.player.inventory, items);
}

const give = (game, ...ids) => { for (const id of ids) game.progress.research[id] = PROJECTS[id].levels.length; };

test('the data: five tools, seven projects with valid needs, a sample item per anomaly kind, tool ids in events', () => {
  assert.deepEqual([...TOOL_IDS], ['rope', 'lantern', 'mask', 'raft', 'picks']);
  for (const id of PROJECT_IDS) {
    const p = PROJECTS[id];
    assert.ok(p.levels.length >= 1 && (p.tool ? TOOLS[p.tool] : p.effect), id);
    for (const l of p.levels) {
      for (const item of Object.keys(l.items)) assert.ok(ITEMS[item], `${id} needs ${item}`);
      for (const r of l.research) assert.ok(PROJECTS[r], `${id} needs ${r}`);
    }
  }
  for (const item of Object.values(SAMPLES)) assert.equal(ITEMS[item].kind, 'sample');
  const tools = new Set(EVENTS.list.flatMap((e) => e.options.map((o) => o.requires?.tool).filter(Boolean)));
  for (const t of tools) assert.ok(TOOLS[t], t);
  for (const t of TOOL_IDS) assert.ok(tools.has(t), `some event has a ${t} option`);
  // The materials pool offers a research sample (§7.1).
  for (const tier of ['inner', 'mid', 'deep']) {
    assert.ok(REWARD_POOLS.materials[tier].slots.some((s) => s.some(([, e]) => Object.keys(e).some((k) => ITEMS[k]?.kind === 'sample'))), tier);
  }
});

test('research takes its items, keeps lore, needs earlier research, and only happens between expeditions', () => {
  const { game } = setup();
  assert.deepEqual(checkResearch(game, 'rope'), { ok: false, reason: 'onExpedition' });
  atHome(game, { wood: 7 });
  const v = checkResearch(game, 'rope');
  assert.equal(v.reason, 'missing');
  assert.deepEqual(v.missing, [{ kind: 'lore', need: 1, have: 0 }]);
  game.progress.lore = ['wrenJournal'];
  const r = doResearch(game, 'rope');
  assert.ok(r.ok);
  assert.deepEqual(r.event, { type: 'researched', project: 'rope', level: 1, levels: 1, spent: { wood: 6 }, tool: 'rope' });
  assert.equal(countOf(game.player.inventory, 'wood'), 1);
  assert.deepEqual(game.progress.lore, ['wrenJournal'], 'lore is kept');
  assert.deepEqual(toolsOf(game), ['rope']);
  assert.deepEqual(checkResearch(game, 'rope'), { ok: false, reason: 'done' });
  assert.deepEqual(checkResearch(game, 'nope'), { ok: false, reason: 'unknownProject' });
  // Climbing picks need the rope researched and 4 lore.
  game.progress.research = {};
  addItems(game.player.inventory, { stone: 8 });
  game.progress.lore = ['wrenJournal', 'companyLedger', 'orderVow', 'tornPage'];
  assert.deepEqual(checkResearch(game, 'picks').missing, [{ kind: 'research', id: 'rope', need: 1, have: 0 }]);
  give(game, 'rope');
  assert.ok(doResearch(game, 'picks').ok);
  assert.ok(hasTool(game, 'picks'));
  // Two-level projects go a level at a time.
  atHome(game, { wood: 6, stone: 12, herbs: 4 });
  assert.ok(doResearch(game, 'wardCharm').ok);
  assert.equal(researchEffect(game, 'ward'), 1);
  assert.deepEqual(needsOf(game, 'wardCharm').map((n) => n.id ?? n.kind), ['stone', 'herbs', 'lore']);
  assert.ok(doResearch(game, 'wardCharm').ok);
  assert.equal(needsOf(game, 'wardCharm'), null);
  // A refusal changes nothing.
  const before = JSON.stringify(game.progress);
  assert.equal(doResearch(game, 'raft').ok, false);
  assert.equal(JSON.stringify(game.progress), before);
});

test('the Raft opens deep water and the Picks mountains, for the player only', () => {
  const { game, world, turns } = setup();
  game.player.position = hex(2, 0);
  game.memory.observe(hex(2, 0), 6);
  assert.equal(groundOf(game), world, 'no tools: the ground is the world');
  assert.equal(turns.perform(game, { type: 'move', to: hex(3, 0) }).ok, false, 'deep water is a wall');
  assert.equal(planRoute(groundOf(game), hex(2, 0), hex(6, 0), { knows: game.memory.isKnown }).status, 'unreachable');
  give(game, 'raft');
  const ground = groundOf(game);
  assert.equal(ground.isWalkable(hex(3, 0)), true);
  assert.equal(ground.terrainAt(hex(3, 0)).moveCost, 3);
  assert.equal(ground.terrainAt(hex(3, 0)).tool, 'raft');
  assert.equal(ground.isWalkable(hex(3, 2)), false, 'mountains still need the picks');
  assert.equal(world.isWalkable(hex(3, 0)), false, 'the world itself (enemies, placement) is unchanged');
  assert.equal(ground.poiAt, world.poiAt, 'everything else reads through');
  assert.equal(planRoute(groundOf(game), hex(2, 0), hex(6, 0), { knows: game.memory.isKnown }).status, 'ok');
  assert.ok(turns.perform(game, { type: 'move', to: hex(3, 0) }).ok);
  give(game, 'rope', 'picks');
  assert.equal(groundOf(game).terrainAt(hex(3, 2)).moveCost, 4);
  assert.match(describeSelection(hex(3, 2), groundOf(game).terrainAt(hex(3, 2)), null), /move cost 4 with your picks/);
});

test('the Ward Charm takes 15% a level off the Wake of travel, rounded per step', () => {
  const { game } = setup();
  const ctx = stepContext(game);
  assert.equal(stepWake(ctx, hex(1, 0)), 0, 'sanctuary ground');
  assert.equal(stepWake(ctx, hex(2, 1)), WAKE_UNITS / 2, 'new grass: 20 units');
  game.progress.research.wardCharm = 1;
  assert.equal(stepWake(stepContext(game), hex(2, 1)), 17);
  game.progress.research.wardCharm = 2;
  assert.equal(stepWake(stepContext(game), hex(2, 1)), 14);
});

test('Wayfarer takes 25% a level off the Wake of every step, after the other discounts, so none is ever free', () => {
  const { game } = setup();
  game.progress.upgrades = { wayfarer: 2 };
  assert.equal(stepWake(stepContext(game), hex(2, 1)), 10, 'new grass: 20 units less 50%');
  game.memory.markWalked(hex(2, 1));
  assert.equal(stepWake(stepContext(game), hex(2, 1)), 5, 'walked grass: 10 units less 50%');
  game.progress.research.wardCharm = 1;
  assert.equal(stepWake(stepContext(game), hex(2, 0)), 9, 'new grass: 20 units less 15%, then half (8.5), rounded');
  const all = { ...stepContext(game), ward: 2, stride: 20, knot: 75, calm: () => 25 };
  assert.ok(stepWake(all, hex(2, 0)) > 0, 'new ground with the full charm and the Burning Tine');
  assert.ok(stepWake(all, hex(2, 1)) > 0, 'walked ground with the full charm and the Wind-knot');
});

test('the Relic case adds a relic slot a level, from relics known', () => {
  const { game } = setup();
  assert.equal(relicSlotsOf(game), 2);
  atHome(game);
  assert.equal(checkResearch(game, 'relicCase').reason, 'missing');
  game.progress.knownRelics = ['hollowCoin', 'thornknot'];
  assert.ok(doResearch(game, 'relicCase').ok);
  assert.equal(relicSlotsOf(game), 3);
  const three = [{ id: 'hollowCoin', slotted: true }, { id: 'thornknot', slotted: true }, { id: 'emberTooth', slotted: true }];
  assert.equal(relicsProblem(three, relicSlotsOf(game)), null);
  assert.match(relicsProblem(three), /more than 2/);
});

test('studying a relic makes it known and keeps it; studying a sample uses it and studies its kind', () => {
  const { game } = setup();
  game.player.relics = [{ id: 'hollowCoin', slotted: true }];
  atHome(game, { driftSample: 1 });
  assert.deepEqual(studiesOf(game), [{ relic: 'hollowCoin' }, { sample: 'driftSample' }]);
  const r = study(game, { relic: 'hollowCoin' });
  assert.ok(r.ok);
  assert.ok(isRelicKnown(game, 'hollowCoin'));
  assert.equal(game.player.relics.length, 1, 'still carried');
  assert.deepEqual(checkStudy(game, { relic: 'hollowCoin' }), { ok: false, reason: 'known' });
  const s = study(game, { sample: 'driftSample' });
  assert.ok(s.ok);
  assert.ok(isStudied(game, 'drift'));
  assert.equal(countOf(game.player.inventory, 'driftSample'), 0);
  assert.ok(game.journal.entries.some((e) => e.type === 'anomalyStudied' && e.kind === 'drift'), 'in the journal');
  assert.deepEqual(studiesOf(game), []);
  assert.deepEqual(checkStudy(game, { sample: 'mirefogSample' }), { ok: false, reason: 'notCarried' });
  assert.deepEqual(checkStudy(game, { sample: 'wood' }), { ok: false, reason: 'badTarget' });
});

test('the Filter Mask: Mirefog still hides you but no longer hurts', () => {
  for (const masked of [false, true]) {
    const { game, world, turns } = setup();
    world.setAnomaly('mirefog', [hex(1, 1), hex(2, 1), hex(2, 2)]);
    game.player.position = hex(0, 1);
    if (masked) give(game, 'mask');
    const hp = game.player.health;
    for (const to of [hex(1, 1), hex(2, 1), hex(2, 2)]) assert.ok(turns.perform(game, { type: 'move', to }).ok);
    assert.equal(game.player.health, masked ? hp : hp - 1, masked ? 'masked' : 'unmasked');
  }
});

test('the Filter Mask: enemies notice you from 1 hex closer, anywhere', () => {
  const { game } = setup();
  const wolf = game.enemies.add('wolf', hex(3, 1));
  const before = detectRangeOf(game, wolf);
  give(game, 'mask');
  assert.equal(detectRangeOf(game, wolf), before - 1);
});

test('gated sites: in deep water or mountains, reached only with a tool, beyond the Inner Wilds, with richer picks', () => {
  for (const seed of ['everwake', 'sim-1', 'shore-42']) {
    const w = createWorld(seed, WORLD.radius);
    // (The pass stands in the rim wall too, but its stair reaches it.)
    const gated = w.pois.filter((p) => p.type !== 'pass' && ['deepWater', 'mountains'].includes(w.tileAt(p).terrain));
    assert.ok(gated.length >= 1 && gated.length <= GATED.perTier.mid + GATED.perTier.deep, `${seed}: ${gated.length}`);
    for (const p of gated) {
      assert.ok(isGated(w, p), `${seed} ${p.q},${p.r}`);
      assert.notEqual(tierOf(w, p), 'inner');
      assert.equal(p.type, GATED.types[w.tileAt(p).terrain]);
    }
    const game = createGame(w);
    const mid = gated.find((p) => tierOf(w, p) === 'mid');
    if (mid) assert.equal(rewardTierOf(game, { at: mid }), 'deep');
    const open = w.pois.find((p) => !isGated(w, p) && tierOf(w, p) === 'mid');
    assert.equal(rewardTierOf(game, { at: open }), 'mid');
    assert.equal(rewardTierOf(game, { at: mid ?? open, travel: true }), 'mid');
  }
});

test('saves keep research and refuse an impossible level', () => {
  const { game } = setup();
  game.progress.research = { raft: 1 };
  assert.equal(researchProblem(game.progress.research), null);
  assert.match(researchProblem({ raft: 2 }), /impossible level/);
  assert.match(researchProblem({ boat: 1 }), /unknown research/);
  const w = createWorld('everwake', WORLD.radius);
  const g = createGame(w);
  g.progress.research = { rope: 1, wardCharm: 2 };
  const data = JSON.parse(JSON.stringify(serializeGame(g, { savedAt: 'x' })));
  const back = restoreGame(data, { radius: WORLD.radius, makeWorld: () => w });
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.game.progress.research, { rope: 1, wardCharm: 2 });
  data.progress.research = { rope: 3 };
  assert.match(restoreGame(data, { radius: WORLD.radius, makeWorld: () => w }).error, /impossible level/);
  // A player out on deep water loads with the Raft, and is refused without it.
  const water = w.cells.find((h) => w.tileAt(h).terrain === 'deepWater' && !w.isRim(h) && !w.poiAt(h) && !g.enemies.at(h));
  g.player.position = water;
  g.progress.research = { raft: 1 };
  const afloat = JSON.parse(JSON.stringify(serializeGame(g, { savedAt: 'x' })));
  assert.ok(restoreGame(afloat, { radius: WORLD.radius, makeWorld: () => w }).ok);
  afloat.progress.research = {};
  assert.match(restoreGame(afloat, { radius: WORLD.radius, makeWorld: () => w }).error, /stands where they cannot/);
  // The world's rim wall stays shut even with the Raft and the Picks.
  const rim = w.cells.find((h) => w.isRim(h) && w.tileAt(h).terrain === 'deepWater');
  g.player.position = rim;
  g.progress.research = { raft: 1 };
  const adrift = JSON.parse(JSON.stringify(serializeGame(g, { savedAt: 'x' })));
  assert.match(restoreGame(adrift, { radius: WORLD.radius, makeWorld: () => w }).error, /stands where they cannot/);
});

test('Workshop text', () => {
  const { game } = setup();
  atHome(game, { wood: 3 });
  const view = researchView(game);
  const rope = projectRow(view.projects.find((p) => p.id === 'rope'));
  assert.equal(rope.name, 'Climbing rope');
  assert.match(rope.detail, /Tool: Climbing rope · .* · 3 \/ 6 wood · 0 \/ 1 lore fragment read/);
  assert.match(rope.note, /need 3 wood, 1 more lore/);
  const ward = projectRow(view.projects.find((p) => p.id === 'wardCharm'));
  assert.match(ward.name, /level 1 of 2/);
  assert.match(ward.detail, /15% less/);
  assert.match(describeResearchEvent({ type: 'researched', project: 'raft', level: 1, levels: 1, spent: { wood: 10, driftSample: 1 }, tool: 'raft' }), /You make the raft from 10 wood, 1 drift sample/);
  assert.match(describeResearchRefused({ reason: 'onExpedition' }), /sanctuary/);
  assert.match(studyRow({ target: { sample: 'mirefogSample' } }).about, /mirefog works/);
  assert.equal(describeTools([]), 'No tools yet');
  assert.equal(describeTools(['rope', 'raft']), 'Tools: Climbing rope, Raft');
  assert.equal(describeNeed({ kind: 'tool', id: 'mask' }), 'Filter mask');
});
