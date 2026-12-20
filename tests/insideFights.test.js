/**
 * Fights inside caves and ruins (docs/INTERIORS_IDEAS.md ideas 53, 70, 87):
 * the terms the hex a fight is fought on sets (data/battleModifiers.js
 * insideTerms, systems/battleFlow.js insideFightTerms), the rules they bring
 * in the battle (`heldBack`, `loudMore`), and the eyes in the dark
 * (systems/interiorThreats.js).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexNeighbors } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { createCombatReactions, fightTermsOf, insideFightTerms } from '../src/systems/battleFlow.js';
import { createBattle, restoreBattle, NO_RULES } from '../src/systems/battle.js';
import { BATTLE_MODIFIERS, insideTerms, validateBattleModifiers, termRules } from '../src/data/battleModifiers.js';
import { BATTLE_CARDS } from '../src/data/battleCards.js';
import { insideLayout } from '../src/systems/interior.js';
import { eyesInDark, threatOfScene } from '../src/systems/interiorThreats.js';
import { siteGuards } from '../src/systems/enemies.js';
import { siteEventOf } from '../src/systems/sites.js';
import { prizeOf } from '../src/systems/events.js';
import { EVENTS } from '../src/data/events.js';
import { PROJECT_IDS, PROJECTS } from '../src/data/research.js';
import { battleTermPills, briefIntent, describeBattleEvent } from '../src/ui/battleText.js';
import { openNextChamber, walkInside } from './helpers/interior.js';
import { STRATEGIES, battleChoice, sceneChoice } from '../tools/sim/policy.mjs';

const R = 40;
const SEEDS = ['everwake', 'alpha', 'beta', 'gamma', 'd', 'e', 'f'];
const worlds = new Map();
const worldOf = (seed) => { if (!worlds.has(seed)) worlds.set(seed, createWorld(seed, R)); return worlds.get(seed); };
const newTurns = () => createTurnSystem({ reactions: createCombatReactions() });

test('the terms a hex inside sets: a cave is dark, a lit lamp lifts it, the narrows need two foes, a ruin’s heart is vaulted', () => {
  assert.deepEqual(validateBattleModifiers(), []);
  assert.deepEqual(insideTerms({ kind: 'cave' }), ['dark']);
  assert.deepEqual(insideTerms({ kind: 'cave', lit: true }), ['lit']);
  assert.deepEqual(insideTerms({ kind: 'ruin' }), []);
  assert.deepEqual(insideTerms({ kind: 'ruin', heart: true }), ['vault']);
  assert.deepEqual(insideTerms({ kind: 'cave', floorRound: 3, foes: 1 }), ['dark'], 'the narrows do nothing against one');
  assert.deepEqual(insideTerms({ kind: 'cave', floorRound: 3, foes: 2 }), ['dark', 'narrow']);
  assert.deepEqual(insideTerms({ kind: 'cave', floorRound: 4, foes: 3 }), ['dark']);
  assert.deepEqual(termRules(['narrow', 'vault', 'lit']), { heldBack: 1, loudMore: 1, glowStart: 1 });
  // Said on the battle screen as pills, the good ones marked.
  const pills = battleTermPills(['narrow', 'vault', 'lit']);
  assert.deepEqual(pills.map((p) => [p.text, p.good]), [['In the narrows', true], ['Under the vault', false], ['Lit hall', true]]);
  for (const id of ['narrow', 'vault', 'lit']) assert.ok(BATTLE_MODIFIERS[id].about.length > 20);
});

test('a lit lamp restores the full cave hand and grants one extra starting Glow', () => {
  const fight = (hexTerms) => createBattle({
    seedNumber: 7, origin: hex(0, 0), rules: { ...NO_RULES, halfHeal: [], ...termRules(insideTerms(hexTerms)) },
    player: { health: 60, maxHealth: 60, attack: 4, defense: 0, cards: { slash: 6 }, pack: {} },
    enemies: [{ id: 1, type: 'wolf', home: hex(1, 0) }],
  });
  const plain = fight({ kind: 'ruin' });
  const dark = fight({ kind: 'cave' });
  const lit = fight({ kind: 'cave', lit: true });
  assert.equal(dark.hand().length, plain.hand().length - 1);
  assert.equal(lit.hand().length, plain.hand().length);
  assert.equal(lit.player().glow, plain.player().glow + 1);
});

test('held back: in the narrows only the foremost enemy acts, the rest wait with their patterns, and the next steps up when it falls', () => {
  const rules = { ...NO_RULES, halfHeal: [], heldBack: 1 };
  const b = createBattle({
    seedNumber: 7, origin: hex(0, 0), rules,
    player: { health: 60, maxHealth: 60, attack: 4, defense: 0, cards: {}, pack: {} },
    enemies: [{ id: 1, type: 'wolf', home: hex(1, 0) }, { id: 2, type: 'wolf', home: hex(2, 0) }],
  });
  const [front, behind] = b.enemies();
  assert.notEqual(front.intent.name, 'heldBack');
  assert.deepEqual(behind.intent, { kind: 'wait', name: 'heldBack' });
  assert.equal(briefIntent(b, behind), 'Held back');
  const turnsBefore = b.enemies().map((e) => e.turns);
  const r = b.act({ type: 'endTurn' });
  assert.ok(r.ok);
  assert.ok(!r.events.some((e) => e.type === 'battleEnemyAttack' && e.id === 2), 'the one behind never strikes');
  const held = r.events.find((e) => e.type === 'battleEnemyWait' && e.id === 2);
  assert.ok(held && /held back/.test(describeBattleEvent(held)));
  const after = b.enemies();
  assert.equal(after[1].turns, turnsBefore[1], 'its pattern waits for it');
  assert.equal(after[0].turns, turnsBefore[0] + 1);
  // Kept by the save.
  const again = restoreBattle(JSON.parse(JSON.stringify(b.serialize())), 7);
  assert.ok(again.ok, again.error);
  assert.equal(again.battle.rules().heldBack, 1);
  // The foremost down, the next comes forward at the next turn.
  const data = b.serialize();
  data.enemies[0].health = 0;
  const next = restoreBattle(data, 7);
  assert.ok(next.ok, next.error);
  next.battle.act({ type: 'endTurn' });
  assert.notEqual(next.battle.enemies()[1].intent.name, 'heldBack');
});

test('under the vault a loud card is twice as loud', () => {
  const loud = Object.values(BATTLE_CARDS).find((c) => c.loud && c.cost <= 1 && !c.charges);
  assert.ok(loud, 'a loud card');
  const noiseOf = (loudMore) => {
    const b = createBattle({
      seedNumber: 3, origin: hex(0, 0), rules: { ...NO_RULES, halfHeal: [], loudMore },
      player: { health: 30, maxHealth: 30, attack: 4, defense: 0, cards: { [loud.id]: 1 }, pack: {} },
      enemies: [{ id: 1, type: 'bear', home: hex(1, 0) }],
    });
    const data = b.serialize();
    data.hand = [loud.id];
    data.draw = [];
    data.discard = [];
    const battle = restoreBattle(data, 3).battle;
    const r = battle.act({ type: 'card', index: 0, target: 1 });
    assert.ok(r.ok, r.reason);
    return battle.noise();
  };
  assert.equal(noiseOf(0), loud.loud);
  assert.equal(noiseOf(1), loud.loud * 2);
});

/** Each free cave and ruin of the test worlds, gone into: `{ game, turns, site }`. */
function* placesInside() {
  for (const seed of SEEDS) {
    const world = worldOf(seed);
    for (const site of world.pois.filter((p) => p.type === 'cave' || p.type === 'ruins')) {
      const game = createGame(world);
      if (siteGuards(game, site).length) continue;
      const stand = hexNeighbors(site).find((h) => world.isWalkable(h) && !game.enemies.at(h));
      if (!stand) continue;
      game.player.position = { q: stand.q, r: stand.r };
      game.memory.observe(game.player.position, 2);
      const turns = newTurns();
      const r = turns.perform(game, { type: 'interact', at: { q: site.q, r: site.r } });
      if (r.ok && game.interior && !game.scene && !game.battle) yield { game, turns, site, world };
    }
  }
}

/** Walk on through the place, the sim answering scenes, until `stop(game)` holds in a battle; the game, or null. */
function fightUntil(stop) {
  for (const { game, turns } of placesInside()) {
    for (let k = 0; k < 5 && game.interior && game.expedition.status === 'active'; k++) {
      if (!openNextChamber(turns, game)) break;
      for (let i = 0; i < 200 && (game.scene || game.battle) && game.expedition.status === 'active'; i++) {
        if (game.battle && game.battle.turn() === 1 && stop(game)) return { game, turns };
        const r = turns.perform(game, game.battle ? battleChoice(game, {}) : sceneChoice(game, { strategy: STRATEGIES.greedy }));
        if (!r.ok) break;
      }
    }
  }
  return null;
}

test('a fight in a ruin’s heart is under the vault, in the battle’s rules, and reads the same after a reload', () => {
  const found = fightUntil((g) => insideLayout(g)?.kind === 'ruin' && insideLayout(g).chambers[insideLayout(g).chamberAt(g.interior.position)]?.heart);
  assert.ok(found, 'some ruin’s heart is fought in');
  const { game } = found;
  assert.ok(fightTermsOf(game).includes('vault'));
  assert.equal(game.battle.rules().loudMore, 1);
  // No land underfoot inside: no cover or high ground from the world's hex.
  const data = JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' })));
  const back = restoreGame(data, { radius: R, makeWorld: () => game.world });
  assert.ok(back.ok, back.error);
  assert.deepEqual(fightTermsOf(back.game), fightTermsOf(game));
  assert.deepEqual(back.game.battle.rules(), game.battle.rules());
});

test('a fight in a cave is in the dark, once, unless the Lantern is carried', () => {
  const found = fightUntil((g) => insideLayout(g)?.kind === 'cave');
  assert.ok(found, 'some cave is fought in');
  const { game } = found;
  assert.ok(fightTermsOf(game).includes('dark'));
  assert.equal(game.battle.rules().drawLess, 1, 'the dark once, whoever named it');
  // The Lantern undoes the dark, as everywhere.
  const id = PROJECT_IDS.find((p) => PROJECTS[p].tool === 'lantern');
  game.progress.research = { ...game.progress.research, [id]: 1 };
  assert.ok(!fightTermsOf(game).includes('dark'));
});

test('eyes in the dark follow each ruin room’s fight or the one encounter waiting in a cave, never in the light', () => {
  let shown = 0;
  let checked = 0;
  for (const { game, turns } of placesInside()) {
    if (checked >= 40) break;
    checked++;
    const layout = insideLayout(game);
    const eyes = eyesInDark(game);
    if (layout.kind === 'cave') assert.ok(eyes.length <= 1, 'the cave’s first scene is one pair of eyes');
    const site = siteEventOf(game, game.world.poiAt(game.interior.at));
    for (const e of eyes) {
      shown++;
      const c = layout.chambers[e.chamber];
      assert.ok(!c.hexes.some((h) => game.interior.memory.isVisible(h)), 'never in the light');
      const id = layout.kind === 'ruin' ? game.interior.ruinRooms[c.index] : site;
      assert.equal(e.threat, threatOfScene(id, { heart: c.heart, kind: layout.kind }));
      assert.ok((layout.kind === 'cave' && e.threat === 'beast') || prizeOf(EVENTS.byId[id], EVENTS.byId).fight);
    }
    if (!eyes.length) continue;
    if (layout.kind === 'cave') {
      const step = openNextChamber(turns, game);
      if (step && game.scene) assert.ok(threatOfScene(game.scene.id) !== null);
    } else {
      // A gated heart can be approached only through a wing, which opens first.
      const c = layout.chambers[eyes[0].chamber];
      walkInside(turns, game, c.at);
      if (game.interior.opened[0]?.chamber === c.index) assert.equal(game.scene.id, game.interior.ruinRooms[c.index]);
    }
  }
  assert.ok(shown > 0, 'some eyes are shown');
  // On the map: none.
  assert.deepEqual(eyesInDark(createGame(worldOf('everwake'))), []);
  assert.equal(threatOfScene(null), null);
});

test('the hex decides: a lamp lit within reach makes a lit hall, a hex with little floor round it is the narrows against two', () => {
  let lit = 0;
  let narrow = 0;
  for (const { game } of placesInside()) {
    const layout = insideLayout(game);
    if (layout.kind !== 'cave') continue;
    const lamp = layout.nooks.find((n) => n.kind === 'light');
    const tight = layout.floor.find((h) => hexNeighbors(h).filter(layout.isWalkable).length <= 3);
    if (lamp) {
      game.interior.position = lamp.at;
      assert.deepEqual(insideFightTerms(game), ['dark'], 'a lamp not lit lights nothing');
      game.interior.claimed = [lamp.index];
      assert.deepEqual(insideFightTerms(game), ['lit']);
      lit++;
    }
    if (tight) {
      game.interior.claimed = [];
      game.interior.position = tight;
      assert.ok(!insideFightTerms(game, 1).includes('narrow'));
      assert.ok(insideFightTerms(game, 2).includes('narrow'));
      narrow++;
    }
    if (lit >= 3 && narrow >= 3) break;
  }
  assert.ok(lit > 0 && narrow > 0);
});

test('the eyes are drawn still with reduced motion, and ask for a repaint only to blink, open or close', async () => {
  const { drawInteriorEyes, OPEN_MS, CLOSE_MS } = await import('../src/render/interiorEyes.js');
  const calls = [];
  const ctx = new Proxy({}, { get: (_, k) => (k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : (...a) => calls.push(k)), set: () => true });
  const view = { originX: 0, originY: 0, size: 40 };
  const eye = { chamber: 0, at: { q: 2, r: -1 }, heart: false, threat: 'fight', distance: 4, wary: false };
  assert.equal(drawInteriorEyes(ctx, view, [eye], { now: 0, motion: false, place: 'a' }), null, 'still: no repaints');
  assert.ok(calls.includes('fill'), 'drawn');
  assert.equal(drawInteriorEyes(ctx, view, [], { now: 10, motion: false, place: 'a' }), null, 'and gone at once');
  // With motion: opening, then waiting for a blink, then closing when no longer shown.
  assert.equal(drawInteriorEyes(ctx, view, [eye], { now: 0, motion: true, place: 'b' }), 16);
  const wait = drawInteriorEyes(ctx, view, [eye], { now: OPEN_MS + 1, motion: true, place: 'b' });
  assert.ok(wait >= 16 && wait < 10000);
  assert.equal(drawInteriorEyes(ctx, view, [], { now: OPEN_MS + 2, motion: true, place: 'b' }), 16, 'closing');
  assert.equal(drawInteriorEyes(ctx, view, [], { now: OPEN_MS + CLOSE_MS + 10, motion: true, place: 'b' }), null, 'closed');
});
