/**
 * The first guardian (docs/THE_CENTRE.md §4): the pass at the middle of the
 * world's north-east edge, the stair cut up to it, the Stair-warden that
 * holds it, and what beating it opens.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexDistance, hexNeighbors } from '../src/world/hex.js';
import { createWorld, floodWalkable, passHexOf, PASS_MIN_RADIUS } from '../src/world/world.js';
import { ENEMY_TYPES, patternOf, phaseOf, validateEnemyType } from '../src/data/enemies.js';
import { GUARDIAN, WORLD } from '../src/data/expeditionTuning.js';
import { POI_TYPES } from '../src/data/pois.js';
import { EVENTS, validateEvent } from '../src/data/events.js';
import { RELICS } from '../src/data/relics.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { createBattle, restoreBattle, NO_RULES } from '../src/systems/battle.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { enemyAttackOf, enemyMaxHealth, eliteOf } from '../src/systems/bands.js';
import { poiState, checkInteract } from '../src/systems/pois.js';
import { sceneEvent } from '../src/systems/sites.js';
import { isPassOpen, relicsNotCarried, carriesRelic } from '../src/systems/relics.js';
import { isGated } from '../src/systems/tools.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import { siteModel } from '../src/render/figurePlace.js';
import * as battleText from '../src/ui/battleText.js';
import * as poiText from '../src/ui/poiText.js';
import { describeEvent } from '../src/ui/clockText.js';
import { winBattle, fleeBattle, loseBattle } from './helpers/battle.js';
import { keepersOf } from '../src/systems/keepers.js';

const O = hex(3, 3);
const W = ENEMY_TYPES.stairWarden;
/** Its first ward, its second, and the health under which it turns. */
const WARD = W.pattern[0].block;
const WARD2 = W.phases[0].pattern[0].block;
const HALF = Math.ceil(W.health * W.phases[0].below);
const you = (over = {}) => ({ health: 200, maxHealth: 200, attack: 4, defense: 1, cards: {}, pack: {}, ...over });
const warden = (over = {}) => ({ id: 1, type: 'stairWarden', home: hex(5, 3), ...over });
const fight = (over = {}) => createBattle({ seedNumber: 4242, origin: O, player: you(over.player), enemies: [warden(over.enemy)], rules: over.rules ?? NO_RULES });
const foe = (b) => b.enemies()[0];
const end = (b) => b.act({ type: 'endTurn' });
/** The battle with the warden's state changed through its save form. */
function patched(b, change) {
  const data = b.serialize();
  change(data.enemies[0], data);
  const r = restoreBattle(data, 4242);
  assert.ok(r.ok, r.error);
  return r.battle;
}

// ---------------------------------------------------------------- the Stair-warden's data

test('the Stair-warden is a valid guardian: its own numbers, a ward every third turn, a harder second phase', () => {
  const d = ENEMY_TYPES.stairWarden;
  assert.deepEqual(validateEnemyType(d, SIGHT_RADIUS), []);
  assert.equal(d.guardian, true);
  assert.deepEqual(d.habitat, {}, 'never placed on the map');
  assert.deepEqual(d.pattern.map((s) => s.kind), ['guard', 'attack', 'attack']);
  assert.ok(d.pattern[1].behind && d.pattern[1].more > 0, 'the blow after the ward is struck from behind it, and is heavy');
  assert.equal(d.phases.length, 1);
  assert.equal(d.phases[0].pattern.length, d.pattern.length, 'the rhythm carries over');
  assert.ok(d.phases[0].pattern[0].block > d.pattern[0].block && d.phases[0].pattern[1].more > d.pattern[1].more);
  assert.equal(patternOf(d, d.health, d.health), d.pattern);
  assert.equal(patternOf(d, HALF, d.health), d.pattern, 'at half it has not yet turned');
  assert.equal(patternOf(d, HALF - 1, d.health), d.phases[0].pattern);
  assert.deepEqual([phaseOf(d, d.health, d.health), phaseOf(d, HALF - 1, d.health), phaseOf(ENEMY_TYPES.wolf, 1, 22)], [0, 1, 0]);
  // Broken definitions are caught.
  assert.ok(validateEnemyType({ ...d, phases: [] }, SIGHT_RADIUS).length);
  assert.ok(validateEnemyType({ ...d, phases: [{ below: 1.2, pattern: d.pattern }] }, SIGHT_RADIUS).length);
  assert.ok(validateEnemyType({ ...d, phases: [{ below: 0.5, pattern: d.pattern.slice(1) }] }, SIGHT_RADIUS).length, 'a phase as long as the first');
  assert.ok(validateEnemyType({ ...d, pattern: [{ kind: 'attack', behind: 1 }] }, SIGHT_RADIUS).length);
  assert.ok(validateEnemyType({ ...d, guardian: 'yes' }, SIGHT_RADIUS).length);
});

test('a guardian keeps its own numbers wherever it stands, is never an elite, and gains attack with each Wake band', () => {
  const world = createWorld('everwake', 40);
  const game = createGame(world);
  const e = { type: 'stairWarden', home: world.pass.foot };
  assert.equal(enemyMaxHealth(world, e), ENEMY_TYPES.stairWarden.health, 'no distance tier');
  assert.equal(eliteOf(world, e), null);
  const quiet = enemyAttackOf(game, e);
  assert.equal(quiet, ENEMY_TYPES.stairWarden.attack);
  game.expedition.wake = 30; // Stirring
  assert.equal(enemyAttackOf(game, e), quiet + GUARDIAN.attackPerBand);
  game.expedition.wake = 120; // Breaking
  assert.equal(enemyAttackOf(game, e), quiet + 4 * GUARDIAN.attackPerBand);
});

// ---------------------------------------------------------------- the ward and the hammer

test('the warden raises its ward, then strikes from behind it: left standing, the hammer lands', () => {
  let b = fight();
  assert.equal(foe(b).intent.name, 'raiseWard');
  let r = end(b);
  assert.ok(r.events.some((e) => e.type === 'battleEnemyDefend' && e.block === WARD));
  assert.equal(foe(b).block, WARD);
  assert.ok(foe(b).intent.behind, 'it shows the blow from behind its ward');
  const d = b.previewIntent(1);
  assert.equal(d.behind, WARD);
  assert.equal(d.total, W.attack + W.pattern[1].more - 1, 'its attack and the hammer, less your armor');
  assert.equal(b.previewTurn().raw, d.total);
  r = end(b);
  const blow = r.events.find((e) => e.type === 'battleEnemyAttack');
  assert.equal(blow.damage, d.total);
  assert.equal(blow.name, 'hammer');
  assert.equal(foe(b).intent.kind, 'attack');
  assert.ok(!foe(b).intent.behind, 'then a plain swing');
  b = patched(b, () => {});
  assert.equal(foe(b).intent.kind, 'attack', 'and it round-trips through a save');
});

test('break the ward and the blow never comes; the preview says so as soon as it is broken', () => {
  // A strong arm goes through the ward within a turn.
  const b = fight({ player: { attack: 12, cards: { slash: 5 } } });
  end(b);
  const before = b.previewIntent(1).total;
  assert.ok(before > 0);
  for (let i = 0; i < 12 && foe(b).block > 0; i++) {
    const a = b.options().find((x) => x.type === 'card' || x.type === 'attack');
    if (!a) break;
    assert.ok(b.act(a).ok);
  }
  assert.equal(foe(b).block, 0, 'the ward is broken');
  assert.deepEqual(b.previewIntent(1), { total: 0, each: 0, hits: 1, behind: 0 });
  assert.equal(b.previewTurn().raw, 0, 'nothing is coming now');
  assert.match(battleText.describeIntent(b, foe(b)), /ward is broken/);
  assert.match(battleText.briefIntent(b, foe(b)), /Ward broken/);
  const health = b.player().health;
  const r = end(b);
  assert.ok(r.events.some((e) => e.type === 'battleEnemyBroken' && e.name === 'hammer'));
  assert.ok(!r.events.some((e) => e.type === 'battleEnemyAttack'));
  assert.equal(b.player().health, health, 'no blow');
  assert.match(describeEvent(r.events.find((e) => e.type === 'battleEnemyBroken')), /ward is broken: the blow never comes/);
});

test('a ward only chipped still stands, and a piercing blow goes past it without breaking it', () => {
  const b = fight({ player: { attack: 8, pouch: [{ id: 'piercingThrust', charges: 3 }] } });
  end(b);
  // The thrust goes past the ward and leaves all of it standing.
  const health = foe(b).health;
  const thrust = b.options().find((a) => a.type === 'pouch');
  assert.ok(b.act(thrust).ok);
  assert.ok(foe(b).health < health);
  assert.equal(foe(b).block, WARD, 'untouched');
  assert.ok(b.act({ type: 'attack', target: 1 }).ok);
  assert.ok(foe(b).block > 0 && foe(b).block < WARD, 'chipped');
  assert.match(battleText.describeIntent(b, foe(b)), /from behind its ward.*break the ward \(\d+ block\)/);
  const r = end(b);
  assert.ok(r.events.some((e) => e.type === 'battleEnemyAttack' && e.name === 'hammer'), 'the hammer still lands');
});

test('hurt below half, the warden changes: a bigger ward, a heavier hammer and a sweep of two blows', () => {
  let b = fight();
  b = patched(b, (e) => { e.health = HALF; });
  const r = b.act({ type: 'attack', target: 1 });
  const phase = r.events.find((e) => e.type === 'battleEnemyPhase');
  assert.deepEqual({ id: phase.id, enemy: phase.enemy, phase: phase.phase }, { id: 1, enemy: 'stairWarden', phase: 1 });
  assert.match(describeEvent(phase), /stands the harder/);
  // What it already shows is carried out; the next intents are the second phase's.
  assert.equal(foe(b).intent.block, WARD);
  end(b);
  assert.equal(foe(b).intent.more, W.phases[0].pattern[1].more, 'a heavier hammer');
  end(b);
  assert.equal(foe(b).intent.hits, 2, 'the sweep');
  end(b);
  assert.equal(foe(b).intent.block, WARD2, 'a bigger ward');
  // Falling within a phase says nothing more.
  const again = b.act({ type: 'attack', target: 1 });
  assert.ok(!again.events.some((e) => e.type === 'battleEnemyPhase'));
});

test('raising its ward stops its bleeding; hurt, every ward also adds to its attack', () => {
  assert.ok(W.pattern[0].staunch && W.phases[0].pattern[0].staunch, 'both wards stop bleeding');
  assert.ok(!W.pattern[0].rage && W.phases[0].pattern[0].rage > 0, 'only the hurt ward grows its attack');
  // Bleeding as it raises the ward: the bleed ticks once, then the ward stops the rest.
  let b = patched(fight(), (e) => { e.bleed = 6; });
  assert.match(battleText.describeIntent(b, foe(b)), /bleeding stops/);
  let r = end(b);
  assert.ok(r.events.some((e) => e.type === 'battleBleed' && e.damage === 6));
  const shut = r.events.find((e) => e.type === 'battleEnemyDefend');
  assert.equal(shut.staunched, 5);
  assert.equal(foe(b).bleed, 0);
  assert.match(describeEvent(shut), /wounds close \(5 Bleed gone\)/);
  // Hurt: each ward raised, 2 more attack for the rest of the fight.
  b = patched(fight(), (e) => { e.health = HALF - 1; });
  assert.equal(foe(b).intent.block, WARD, 'what it showed before turning is carried out');
  end(b); end(b); end(b);
  assert.equal(foe(b).intent.block, WARD2);
  const rage = W.phases[0].pattern[0].rage;
  assert.match(battleText.briefIntent(b, foe(b)), new RegExp(`\\+${rage} attack`));
  const before = foe(b).rage;
  r = end(b);
  assert.ok(r.events.some((e) => e.type === 'battleEnemyDefend' && e.rage === rage && e.total === before + rage));
  assert.equal(foe(b).rage, before + rage);
  assert.equal(b.previewIntent(1).total, W.attack + rage + W.phases[0].pattern[1].more - 1, 'the hammer carries it');
  // Broken steps are caught.
  assert.ok(validateEnemyType({ ...W, pattern: [{ kind: 'guard', block: 5, staunch: 0 }, ...W.pattern.slice(1)] }, SIGHT_RADIUS).length);
  assert.ok(validateEnemyType({ ...W, pattern: [{ kind: 'ward', block: 5, staunch: 2 }, ...W.pattern.slice(1)] }, SIGHT_RADIUS).length);
});

test('a guardian can’t be put to sleep', () => {
  const b = fight({ player: { cards: { firstVerse: 5 } } });
  const play = b.options().find((a) => a.type === 'card');
  const r = b.act(play);
  assert.ok(r.events.some((e) => e.type === 'battleResisted' && e.status === 'lulled'));
  assert.equal(foe(b).lulled, 0);
});

// ---------------------------------------------------------------- the pass in the world

test('the pass stands at the middle of the north-east edge, in the rim wall, with a stair cut up to it', () => {
  assert.deepEqual(passHexOf(85), hex(84, -42));
  for (const seed of ['everwake', 'alder', 'brine', 'sim-9', 'shore-42']) {
    const w = createWorld(seed, WORLD.radius);
    const { at, foot, stair } = w.pass;
    assert.deepEqual(at, passHexOf(WORLD.radius), seed);
    // The middle of the north-east edge: on the edge q = R − 1, as far from one corner as from the other.
    assert.equal(at.q, WORLD.radius - 1);
    assert.equal(hexDistance(at, hex(0, 0)), WORLD.radius - 1);
    assert.ok(Math.abs(hexDistance(at, hex(WORLD.radius - 1, -(WORLD.radius - 1))) - hexDistance(at, hex(WORLD.radius - 1, 0))) <= 1, `${seed}: mid-edge`);
    assert.equal(w.tileAt(at).terrain, 'mountains');
    assert.ok(w.isRim(at) && !w.isWalkable(at), `${seed}: the pass is in the wall`);
    const poi = w.poiAt(at);
    assert.deepEqual({ type: poi.type, name: poi.name, uses: poi.uses }, { type: 'pass', name: 'The cliff stair', uses: 1 });
    assert.equal(w.pois.filter((p) => p.type === 'pass').length, 1);
    // The stair: rocky ground from beside the pass to ground the sanctuary can walk to, each step beside the last.
    assert.deepEqual(foot, stair[0]);
    assert.equal(hexDistance(foot, at), 1);
    for (let i = 0; i < stair.length; i++) {
      assert.equal(w.tileAt(stair[i]).terrain, 'rocky', `${seed}: stair ${i}`);
      if (i) assert.equal(hexDistance(stair[i], stair[i - 1]), 1);
      assert.equal(w.resourceAt(stair[i]), null);
      assert.equal(w.poiAt(stair[i]), null);
    }
    const home = new Set(floodWalkable(w.sanctuary, w.isWalkable).map((h) => `${h.q},${h.r}`));
    assert.ok(home.has(`${foot.q},${foot.r}`), `${seed}: the foot of the stair can be walked to`);
    assert.ok(!isGated(w, at), `${seed}: no tool is needed`);
    // The rim's sea never laps the stair.
    for (const h of stair.slice(0, WORLD.rimMin)) for (const n of hexNeighbors(h)) assert.notEqual(w.tileAt(n)?.terrain, 'deepWater');
    // Quiet ground: nothing lives near the pass, no other site stands by it, and a waystone waits within reach.
    for (const s of w.enemySpawns) assert.ok(hexDistance(s, at) >= GUARDIAN.clearing, `${seed}: an enemy lives ${hexDistance(s, at)} from the pass`);
    assert.ok(!w.enemySpawns.some((s) => ENEMY_TYPES[s.type].guardian), 'the guardian is its scene’s, not the map’s');
    for (const p of w.pois) if (p !== poi) assert.ok(hexDistance(p, at) >= GUARDIAN.waystoneFrom, `${seed}: ${p.type} ${hexDistance(p, at)} from the pass`);
    const stone = w.pois.filter((p) => p.type === 'waystone' && hexDistance(p, at) <= GUARDIAN.waystoneWithin);
    assert.ok(stone.length >= 1, `${seed}: a waystone by the pass`);
    assert.ok(stone.every((p) => home.has(`${p.q},${p.r}`)), `${seed}: and it can be walked to`);
  }
  assert.equal(createWorld('everwake', PASS_MIN_RADIUS - 8).pass, null, 'a map too small has none');
});

test('the pass type and its events are valid: its scene is never drawn, and only it opens a pass', () => {
  const def = POI_TYPES.pass;
  assert.equal(def.effect, 'pass');
  assert.ok(ENEMY_TYPES[def.guardian].guardian);
  const held = EVENTS.byId[def.event];
  assert.ok(held.manual && held.sites.length === 1 && held.sites[0] === 'pass');
  const climb = held.options[0].outcomes[0].effects;
  assert.deepEqual(climb.map((e) => Object.keys(e)[0]), ['battle', 'pass', 'relic', 'teach', 'chain']);
  assert.deepEqual(climb[0].battle.enemies, ['stairWarden']);
  assert.ok(RELICS[climb[2].relic].guardian);
  assert.ok(EVENTS.byId[climb[4].chain].followUp);
  assert.ok(held.options.filter((o) => o.outcomes.every((out) => out.effects.length === 0)).length >= 2, 'looking and leaving cost nothing');
  // A pass effect anywhere else, or with no fight before it, is refused.
  const bad = (change) => { const d = JSON.parse(JSON.stringify(held)); change(d); return validateEvent(d); };
  assert.ok(bad((d) => { d.sites = ['ruins']; }).some((p) => /only a pass event opens a pass/.test(p)));
  assert.ok(bad((d) => { d.options[0].outcomes[0].effects.shift(); }).some((p) => /a pass opens after a battle/.test(p)));
  assert.ok(bad((d) => { d.options[0].outcomes[0].effects[1] = { pass: 1 }; }).length);
});

// ---------------------------------------------------------------- the scene

/**
 * A game with the player at the foot of the stair, the pass in sight. The stair's seals are broken (each of this
 * small world's keepers has fallen: systems/keepers.js), so the stair can be gone down; `sealed` leaves them whole.
 * (The seals themselves are tests/keepers.test.js.)
 */
function atThePass(seed = 'everwake', { sealed = false } = {}) {
  const world = createWorld(seed, 40);
  const game = createGame(world);
  if (!sealed) for (const k of keepersOf(game)) game.enemies.kill(k);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  game.player.position = { ...world.pass.foot };
  game.memory.observe(game.player.position, 4);
  return { world, game, turns, at: world.pass.at };
}
const roundTrip = (game) => restoreGame(JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' }))), { radius: 40 });
const climb = (turns, game, at) => turns.perform(game, { type: 'interact', at });
const choose = (turns, game, option) => turns.perform(game, { type: 'eventChoose', option });

test('the pass is known from the first day: pinned on the map with its hint, and written in the journal', () => {
  const world = createWorld('everwake', 40);
  const game = createGame(world);
  const at = world.pass.at;
  assert.ok(game.memory.isSighted(at) && !game.memory.isKnown(at));
  const told = game.log.find((e) => e.type === 'discovered' && e.poi === 'pass');
  assert.ok(told.known && told.sighted);
  assert.match(describeEvent(told), /^The old road ends at The cliff stair \(pass\) · \d+ hexes north-east · A stair cut down into the cliff, and something standing on it\.$/);
  assert.match(poiText.journalText(game.journal.entries.find((e) => e.poi === 'pass')), /^Known from the first day: The cliff stair \(pass\)/);
  const s = poiState(game, at);
  assert.equal(s.held, true);
  assert.equal(poiText.describePoi(s), 'The cliff stair (pass) · held · A stair cut down into the cliff, and something standing on it.');
  assert.deepEqual(siteModel(s), { key: 'pass', lit: 1, dim: false, centred: true, guardian: 'stairWarden', face: world.pass.foot });
  // It can't be used from afar, and the save keeps the pin.
  assert.equal(checkInteract(game, at).reason, 'unexplored');
  const back = roundTrip(game);
  assert.ok(back.ok, back.error);
  assert.ok(back.game.memory.isSighted(at));
});

test('looking at the warden and going back down spend nothing: the scene can be opened again', () => {
  const { game, turns, at } = atThePass();
  const r = climb(turns, game, at);
  assert.ok(r.ok, r.reason);
  const opened = r.events.find((e) => e.type === 'interacted');
  assert.equal(opened.held, true);
  assert.equal(describeEvent(opened), 'The cliff stair (pass): The cliff stair');
  assert.equal(sceneEvent(game).id, 'stairWarden');
  // A save taken with the scene up loads, though the site is not spent.
  const saved = roundTrip(game);
  assert.ok(saved.ok, saved.error);
  const watched = choose(turns, game, 1);
  assert.match(watched.events[0].text, /the hammer stays where it is/);
  assert.equal(game.scene, null);
  assert.equal(game.changes.poiUsesTaken(at), 0);
  assert.ok(climb(turns, game, at).ok, 'again');
  assert.ok(choose(turns, game, 2).ok);
  assert.equal(game.scene, null);
  assert.equal(poiState(game, at).held, true);
  assert.ok(!isPassOpen(game));
});

test('fleeing the warden leaves the pass held and the warden whole: it is not left on the map', () => {
  const { game, turns, at } = atThePass();
  climb(turns, game, at);
  const started = choose(turns, game, 0);
  assert.ok(started.events.some((e) => e.type === 'battleStarted'));
  const inFight = game.enemies.list.find((e) => e.type === 'stairWarden');
  assert.equal(inFight.maxHealth, ENEMY_TYPES.stairWarden.health);
  assert.ok(!inFight.elite);
  const startHealth = game.battle.enemies()[0].health;
  // Wound it, then flee.
  assert.ok(turns.perform(game, { type: 'battleBasic', kind: 'attack', target: inFight.id }).ok);
  const fled = fleeBattle(turns, game);
  assert.ok(fled.events.some((e) => e.type === 'eventAbandoned'));
  assert.equal(game.scene, null);
  assert.ok(!game.enemies.list.some((e) => e.type === 'stairWarden'), 'gone from the map');
  assert.equal(poiState(game, at).held, true);
  assert.ok(!carriesRelic(game, 'wardensSeal'));
  // Next time it is whole again.
  climb(turns, game, at);
  choose(turns, game, 0);
  assert.equal(game.battle.enemies()[0].health, startHealth);
  const back = roundTrip(game);
  assert.ok(back.ok, back.error);
});

test('falling to the warden ends the expedition; the pass is still held', () => {
  const { game, turns, at } = atThePass();
  climb(turns, game, at);
  choose(turns, game, 0);
  const lost = loseBattle(turns, game);
  assert.ok(lost.events.some((e) => e.type === 'defeated'));
  assert.notEqual(game.expedition.status, 'active');
  assert.ok(!game.enemies.list.some((e) => e.type === 'stairWarden'));
  assert.equal(poiState(game, at).held, true);
});

test('beating the warden opens the pass for good: its relic, a technique, the open stair, and the journal', () => {
  const { game, turns, at } = atThePass();
  assert.ok(!relicsNotCarried(game).includes('wardensSeal'), 'no pick offers its relic while the pass is held');
  climb(turns, game, at);
  choose(turns, game, 0);
  const won = winBattle(turns, game, { spoils: 'leave' });
  assert.ok(won.events.some((e) => e.type === 'battleWon'));
  // The spoils first: a technique of the guardian's rarity or better, then the rest of the scene.
  const offered = won.events.find((e) => e.type === 'spoilsOffered');
  assert.equal(offered.reward, GUARDIAN.reward);
  assert.equal(game.changes.poiUsesTaken(at), 0, 'not open until the pick is answered');
  const mid = roundTrip(game);
  assert.ok(mid.ok, mid.error);
  const picked = turns.perform(game, { type: 'eventPick', choice: null });
  assert.ok(picked.ok, picked.reason);
  const opened = picked.events.find((e) => e.type === 'passOpened');
  assert.deepEqual(opened, { type: 'passOpened', at, poi: 'pass', name: 'The cliff stair', guardian: 'stairWarden' });
  // …and the quest to defeat the Stair-warden is done.
  assert.ok(picked.events.some((e) => e.type === 'questDone' && e.quest === 'warden') && game.progress.quests.includes('warden'));
  assert.match(describeEvent(opened), /is open: its warden has fallen/);
  assert.ok(picked.events.some((e) => e.type === 'relicFound' && e.relic === 'wardensSeal'));
  assert.ok(carriesRelic(game, 'wardensSeal'));
  assert.ok(isPassOpen(game));
  // The scene goes on to the open stair, which says plainly that this is as far as the game goes.
  assert.equal(sceneEvent(game).id, 'stairOpen');
  assert.match(sceneEvent(game).text, /as far as Everwake goes for now/);
  const there = roundTrip(game);
  assert.ok(there.ok, there.error);
  assert.ok(choose(turns, game, 0).ok);
  assert.equal(game.scene, null);
  // Open for good.
  const s = poiState(game, at);
  assert.equal(s.held, false);
  assert.equal(poiText.describePoi(s), 'The cliff stair (pass) · open · An empty stair, going down into the dark.');
  assert.deepEqual(siteModel(s), { key: 'passOpen', lit: 0, dim: false, centred: true, guardian: null, face: game.world.pass.foot });
  assert.equal(checkInteract(game, at).reason, 'spent');
  assert.match(poiText.journalText(game.journal.entries.find((e) => e.type === 'passOpened')), /^Opened The cliff stair \(pass\): its warden has fallen$/);
  const after = roundTrip(game);
  assert.ok(after.ok, after.error);
  assert.ok(isPassOpen(after.game));
});

test('the Warden’s Seal starts each fight with Ward 8, and picks can offer it once the pass is open', () => {
  assert.deepEqual(RELICS.wardensSeal.rules, { startWard: 8, startWake: 10 });
  const b = fight({ rules: { ...NO_RULES, halfHeal: [], startWard: 8 } });
  assert.equal(b.player().ward, 8);
  assert.equal(fight().player().ward, 0);
  const { game, turns, at } = atThePass();
  climb(turns, game, at);
  choose(turns, game, 0);
  winBattle(turns, game);
  assert.ok(isPassOpen(game));
  // Lost with the pack on a defeat, it can be found again.
  game.player.relics = [];
  assert.ok(relicsNotCarried(game).includes('wardensSeal'));
});
