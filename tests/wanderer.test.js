/**
 * The wanderer (data/wanderer.js, systems/wanderer.js): spells start every
 * fight with the wanderer's own Focus, each background gives its gift, and
 * the choice is kept, refused mid-expedition and saved.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BATTLE_CARDS } from '../src/data/battleCards.js';
import { BACKGROUNDS, CLOAKS, LANTERNS, DEFAULT_WANDERER } from '../src/data/wanderer.js';
import { PLAYER_BASE } from '../src/entities/player.js';
import { createTurnSystem, setOut } from '../src/core/game.js';
import { createBattle, battlePlayerFrom, NO_RULES } from '../src/systems/battle.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { playerStats } from '../src/systems/combat.js';
import { sightRadiusOf } from '../src/systems/expedition.js';
import { chooseWanderer, checkChooseWanderer, wandererOf } from '../src/systems/wanderer.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import { hex } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { createGame } from '../src/core/game.js';
import { asciiGame } from './helpers/asciiMap.js';
import { loseBattle } from './helpers/battle.js';

const FIELD = [
  '. . . . . . . . . . . .',
  'S . . . . . . . . . . .',
  '. . . . . . . . . . . .',
];
function setup() {
  const { game } = asciiGame(FIELD);
  return { game, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}
/** A fight from the game's player, with a hand of Sparks, against a skeleton (defense 2). */
function sparkFight(game) {
  const player = { ...battlePlayerFrom(game.player), cards: { spark: 5 }, pack: {} };
  return createBattle({ seedNumber: 7, origin: hex(3, 3), player, enemies: [{ id: 1, type: 'skeleton', home: hex(4, 3) }], rules: NO_RULES });
}
/** End the expedition (a defeat out past the sanctuary's ward), so the next one can be set out on. */
function endIt(turns, game) {
  game.player.position = hex(9, 1);
  game.enemies.add('wolf', hex(10, 1)).mode = 'hunting';
  turns.perform(game, { type: 'wait' });
  loseBattle(turns, game);
}

test('every fight starts with the wanderer’s Focus, so a spell deals its power and that much more', () => {
  const { game } = setup();
  assert.equal(PLAYER_BASE.focus, 3);
  const b = sparkFight(game);
  assert.equal(b.player().focus, PLAYER_BASE.focus);
  const at = b.hand().indexOf('spark');
  assert.equal(b.previewOn({ type: 'card', index: at }, 1).damage, BATTLE_CARDS.spark.attack.bonus + PLAYER_BASE.focus, 'armor still doesn’t turn it');
});

test('each background gives its gift, and only its own', () => {
  const base = (() => { const { game } = setup(); game.player.background = null; return { stats: playerStats(game.player), sight: sightRadiusOf(game) }; })();
  for (const b of BACKGROUNDS) {
    const { game, turns } = setup();
    // Chosen as if the Company's Ledger had opened every background (ledger.test.js has the locking).
    game.progress.wanderer = { ...wandererOf(game), background: b.id };
    endIt(turns, game);
    assert.ok(setOut(game).ok);
    assert.equal(game.player.background, b.id, 'taken on at setting out');
    const s = playerStats(game.player);
    const g = b.gift;
    assert.deepEqual(
      [s.attack, s.defense, s.focus, game.player.maxHealth, sightRadiusOf(game)],
      [base.stats.attack + (g.attack ?? 0), base.stats.defense + (g.defense ?? 0), base.stats.focus + (g.focus ?? 0),
        PLAYER_BASE.maxHealth + (g.maxHealth ?? 0), base.sight + (g.sight ?? 0)],
      b.id,
    );
  }
  // A Warden-taught wanderer's spells deal 2 more again.
  const { game } = setup();
  game.player.background = 'wardenTaught';
  assert.equal(sparkFight(game).player().focus, PLAYER_BASE.focus + 2);
});

test('a new world’s wanderer can be chosen before the first step; then only the look can change', () => {
  const { game, turns } = setup();
  assert.deepEqual(wandererOf(game), DEFAULT_WANDERER);
  assert.equal(game.player.maxHealth, PLAYER_BASE.maxHealth + 4, 'Hardy by default');
  // At the very start the background is taken on at once.
  let r = chooseWanderer(game, { cloak: CLOAKS[2].id, lantern: LANTERNS[1].id, background: 'hunter' });
  assert.ok(r.ok);
  assert.deepEqual([game.player.background, game.player.maxHealth, game.player.health], ['hunter', PLAYER_BASE.maxHealth, PLAYER_BASE.maxHealth]);
  // Once time has passed, the background holds; the look still changes.
  turns.perform(game, { type: 'wait' });
  const before = JSON.stringify(game.progress.wanderer);
  r = chooseWanderer(game, { ...wandererOf(game), background: 'hardy' });
  assert.deepEqual([r.ok, r.reason], [false, 'onExpedition']);
  assert.equal(JSON.stringify(game.progress.wanderer), before, 'a refusal changes nothing');
  assert.ok(chooseWanderer(game, { ...wandererOf(game), cloak: 'oxblood' }).ok);
  assert.equal(wandererOf(game).cloak, 'oxblood');
  // Between expeditions anything goes, and it is taken on at setting out.
  endIt(turns, game);
  assert.ok(chooseWanderer(game, { ...wandererOf(game), background: 'hardy' }).ok);
  assert.equal(game.player.background, 'hunter', 'not until setting out');
  assert.ok(setOut(game).ok);
  assert.deepEqual([game.player.background, game.player.maxHealth], ['hardy', PLAYER_BASE.maxHealth + 4]);
  // Nonsense is refused.
  for (const bad of [null, {}, { ...DEFAULT_WANDERER, cloak: 'plaid' }, { ...DEFAULT_WANDERER, background: 'toString' }]) {
    assert.equal(checkChooseWanderer(game, bad).reason, 'unknownChoice');
  }
});

test('the wanderer is saved, and a save with an unknown one is refused', () => {
  const world = createWorld('everwake', 40);
  const opts = { radius: 40, makeWorld: () => world };
  const game = createGame(world);
  chooseWanderer(game, { cloak: 'dusk', lantern: 'wisp', background: 'hunter' });
  game.progress.wanderer.background = 'wayfinder'; // as if the Company's Ledger had opened it
  game.player.background = 'wayfinder';
  const data = serializeGame(game);
  const back = restoreGame(data, opts);
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.game.progress.wanderer, { cloak: 'dusk', lantern: 'wisp', background: 'wayfinder' });
  assert.equal(back.game.player.background, 'wayfinder');
  const bad = structuredClone(data);
  bad.progress.wanderer.lantern = 'neon';
  assert.equal(restoreGame(bad, opts).ok, false);
  const bad2 = structuredClone(data);
  bad2.player.background = 'dragon';
  assert.equal(restoreGame(bad2, opts).ok, false);
});
