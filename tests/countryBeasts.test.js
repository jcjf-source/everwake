/**
 * The countries' beasts and lords in a fight (data/enemies/countryTypes.js):
 * what each lays on you and how it is answered (Chill, Spores, a hold), and
 * the moves with an answer of their own (a charge that breaks on block, a
 * stoke that can be stopped, dead that get up, embers that burst). Every one
 * is shown as it will be, said in words, and kept by a save.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { rollLoot } from '../src/world/enemyPlacement.js';
import { COUNTRIES } from '../src/data/countries.js';
import { ENEMY_TYPES, ENEMY_TYPE_IDS, patternOf, validateEnemyType } from '../src/data/enemies.js';
import { damageOf } from '../src/systems/combat.js';
import {
  createBattle, restoreBattle, BATTLE_ENERGY, BATTLE_HAND, CHILL_MOST, HELD_ENERGY, SPORES_BRUSHED, SPORES_FULL, SPORES_HARM,
} from '../src/systems/battle.js';
import * as battleText from '../src/ui/battleText.js';
import { battleFx } from '../src/ui/battleFx.js';
import { hintsFor } from '../src/ui/hintText.js';
import { GLYPHS } from '../src/ui/glyphs.js';
import { anEnemy, theEnemy, TheEnemy } from '../src/ui/enemyNames.js';

const SEED = 77;
const DECK = { slash: 3, lunge: 1, brace: 3, dodge: 1, rend: 3, findGap: 3 };
const enemy = (type, id = 1, over = {}) => ({ id, type, home: hex(4 + id, 3), ...over });
const fight = (types, player = {}) => createBattle({
  seedNumber: SEED, origin: hex(3, 3), enemies: types.map((t, i) => (typeof t === 'string' ? enemy(t, i + 1) : enemy(t.type, i + 1, t))),
  player: { health: 400, maxHealth: 400, attack: 4, defense: 1, cards: DECK, pack: {}, ...player },
});
/** The fight with its save form changed. */
function patched(b, change) {
  const data = JSON.parse(JSON.stringify(b.serialize()));
  change(data);
  const r = restoreBattle(data, SEED);
  assert.ok(r.ok, r.error);
  return r.battle;
}
const foe = (b, id = 1) => b.enemies().find((e) => e.id === id);
const end = (b) => b.act({ type: 'endTurn', keep: [] });
const of = (r, type) => r.events.filter((e) => e.type === type);
/** The fight with enemy 1 showing the step `name` of its pattern: turns ended until it does. */
function showing(b, name) {
  for (let i = 0; i < 12; i++) {
    if (foe(b).intent.name === name) return b;
    end(b);
  }
  throw new Error(`${name} never shown`);
}

test('every beast and lord is well formed, with words for all it does, and every lord changes when it is hurt', () => {
  for (const id of ENEMY_TYPE_IDS) assert.deepEqual(validateEnemyType(ENEMY_TYPES[id]), [], id);
  for (const id of COUNTRIES.flatMap((c) => [c.beast, c.lord]).filter(Boolean)) {
    const def = ENEMY_TYPES[id];
    if (def.lord) assert.notDeepEqual(patternOf(def, 1, def.health), def.pattern, `${id} has a second phase`);
    for (const low of [false, true]) {
      let b = fight([id]);
      if (low) b = patched(b, (d) => { d.enemies[0].health = Math.floor(d.enemies[0].maxHealth * 0.45); });
      for (let turn = 0; turn < 8 && !b.outcome(); turn++) {
        const [e] = battleText.battleEnemies(b);
        for (const said of [e.brief, e.briefShort, e.intentText, e.label]) assert.ok(said && !/undefined|NaN|null/.test(said), `${id}: ${said}`);
        assert.ok(e.briefShort.length <= 32, `${id}: short for a narrow plate: ${e.briefShort}`);
        for (const tag of [...e.tags, ...battleText.battleTable(b).tags]) assert.notEqual(battleText.tagNote(tag), tag, `${tag} is explained`);
        const r = end(b);
        for (const ev of r.events) {
          const said = battleText.describeBattleEvent(ev);
          assert.ok(said !== null && !/undefined|NaN|the [Tt]he /.test(said), `${id} ${ev.type}: ${said}`);
        }
        battleFx(r.events);
      }
    }
  }
  for (const id of ['chill', 'spores', 'held', 'unrested', 'embers']) assert.ok(GLYPHS[id], id);
});

test('what a fight shows is what happens: ending the turn costs what the preview said, against every one of them', () => {
  for (const id of COUNTRIES.flatMap((c) => [c.beast, c.lord]).filter(Boolean)) {
    const b = fight([id, 'cinderling'], { health: 4000, maxHealth: 4000 });
    for (let turn = 0; turn < 9 && !b.outcome(); turn++) {
      const act = turn % 2 ? { type: 'guard' } : { type: 'attack', target: battleText.firstFoe(b) };
      const shown = b.preview(act);
      b.act(act);
      for (const e of b.enemies()) if (shown.foes[e.id]) assert.equal(shown.foes[e.id].after, e.health, `${id} turn ${turn}`);
      const coming = b.preview({ type: 'endTurn' }).coming;
      const health = b.player().health;
      const twin = patched(b, () => {});
      const r = end(b);
      // (Bleeding is told on your plate, not with the blows.)
      const bled = of(r, 'battleBleed').filter((e) => e.player).reduce((n, e) => n + e.damage, 0);
      assert.deepEqual(end(twin), r, `${id}: loaded, it goes on the same`);
      assert.deepEqual(twin.serialize(), b.serialize());
      const lost = health - b.player().health;
      assert.equal(lost, coming.total + (coming.bloom ?? 0) + bled, `${id} turn ${turn}`);
    }
  }
});

// ---------------------------------------------------------------- the cold

test('Chill: a card fewer a turn until it wears off, never more than a few, and any Glow spent burns it all off', () => {
  let b = fight(['rimewolf'], { weapon: 'shortSword' });
  assert.equal(foe(b).intent.chill, 2);
  let r = end(b);
  assert.deepEqual(of(r, 'battleAfflicted').map((e) => [e.status, e.total]), [['chill', 2]]);
  assert.equal(of(r, 'battleNumbed').length, 1);
  assert.equal(b.player().chill, 1);
  assert.equal(b.hand().length, BATTLE_HAND - 1, 'a card fewer');
  // The lunge is harder on the chilled, and the number shown falls as soon as it is burned off.
  const cold = b.previewIntent(1).total;
  b = patched(b, (d) => { d.player.glow = 5; });
  r = b.act({ type: 'skill', target: 1 });
  assert.ok(r.ok, r.reason);
  assert.equal(cold - b.previewIntent(1).total, 6);
  assert.deepEqual(of(r, 'battleShaken').map((e) => [e.status, e.total]), [['chill', 0]]);
  assert.equal(b.player().chill, 0);
  // It never piles past its most.
  b = patched(fight(['rimewolf']), (d) => { d.player.chill = CHILL_MOST; });
  end(b);
  assert.equal(b.player().chill, CHILL_MOST - 1);
  // A blow blocked whole chills nobody.
  b = patched(fight(['rimewolf']), (d) => { d.player.block = 60; });
  assert.equal(of(end(b), 'battleAfflicted').length, 0);
});

// ---------------------------------------------------------------- the spores

test('Spores: laid on you whatever you block, brushed off by Guard, and at their fill they bloom past block', () => {
  let b = patched(fight(['gloamcap']), (d) => { d.player.block = 60; });
  assert.equal(foe(b).intent.name, 'puff');
  const puff = foe(b).intent.spores;
  end(b);
  assert.equal(b.player().spores, puff, 'no block keeps them off');
  const r = b.act({ type: 'guard' });
  assert.equal(b.player().spores, puff - SPORES_BRUSHED);
  assert.match(battleText.describeBattleEvent(of(r, 'battleShaken')[0]), /brush off 2 Spores/);
  // At the fill: told before it happens, and it goes past block.
  b = patched(fight(['wolf']), (d) => { d.player.spores = SPORES_FULL + 1; d.player.block = 60; });
  const shown = b.preview({ type: 'endTurn' }).coming;
  assert.deepEqual([shown.total, shown.bloom], [0, SPORES_HARM]);
  assert.match(battleText.battleThreat(b).plate, /Spores bloom: −9/);
  const before = b.player().health;
  const bloom = of(end(b), 'battleBloom')[0];
  assert.deepEqual([bloom.damage, before - b.player().health, b.player().spores], [SPORES_HARM, SPORES_HARM, 1]);
  // And it can be the end of you, which is said too.
  b = patched(fight(['wolf'], { health: 8, maxHealth: 24 }), (d) => { d.player.spores = SPORES_FULL; d.player.block = 60; });
  assert.equal(b.preview({ type: 'endTurn' }).coming.lethal, true);
  const death = end(b);
  assert.equal(death.outcome, 'defeated');
  assert.deepEqual(of(death, 'battleDefeated'), [{ type: 'battleDefeated', spores: true }]);
  // Bleeding resolves first. A lethal tick prevents the bloom.
  const bleeding = patched(fight(['wolf'], { health: 1 }), (d) => {
    Object.assign(d.player, { spores: SPORES_FULL, block: 60, bleed: 1 });
  });
  const tick = end(bleeding);
  assert.deepEqual(of(tick, 'battleDefeated'), [{ type: 'battleDefeated', bleed: true }]);
  assert.equal(of(tick, 'battleBloom').length, 0);
});

// ---------------------------------------------------------------- the hold

test('a hold: less energy each turn and no flight, until you have hurt it by as much as its grip', () => {
  const b = fight(['mirelurk']);
  const r = end(b);
  const { grip } = of(r, 'battleAfflicted').map((e) => ({ grip: e.total }))[0];
  assert.equal(foe(b).grip, grip);
  assert.ok(b.held());
  assert.equal(b.player().energy, BATTLE_ENERGY - HELD_ENERGY);
  assert.deepEqual(b.check({ type: 'flee' }), { ok: false, reason: 'held' });
  assert.match(battleText.describeBattleRefused('held'), /hold of you/);
  assert.ok(battleText.battleTable(b).tags.includes('Held'));
  // The pull is worse while it has you.
  const held = b.previewIntent(1).total;
  const hit = b.act({ type: 'attack', target: 1 });
  const dealt = of(hit, 'battleStrike')[0].damage;
  assert.equal(foe(b).grip, grip - dealt, 'each point loosens it by one');
  const free = patched(b, (d) => { d.enemies[0].grip = 1; d.hand = ['slash']; });
  const loose = free.act({ type: 'card', index: 0, target: 1 });
  assert.equal(of(loose, 'battleGripBroken').length, 1);
  assert.ok(!free.held());
  assert.equal(held - free.previewIntent(1).total, 5);
  assert.equal(free.check({ type: 'flee' }).ok, true);
  end(free);
  assert.equal(free.player().energy, BATTLE_ENERGY);
});

// ---------------------------------------------------------------- the charge

test('a charge met with the block it names breaks on you: the beast is thrown, off balance, and loses its next turn', () => {
  const at = showing(fight(['rustantler']), 'gore');
  const { breaks } = foe(at).intent;
  assert.match(battleText.battleEnemies(at)[0].intentText, new RegExp(`meet it with ${breaks} block`));
  const short = patched(at, (d) => { d.player.block = breaks - 1; });
  assert.equal(of(end(short), 'battleEnemyThrown').length, 0);
  const met = patched(at, (d) => { d.player.block = breaks; });
  assert.match(battleText.battleEnemies(met)[0].intentText, /your block will break it/);
  assert.equal(of(end(met), 'battleEnemyThrown').length, 1);
  assert.deepEqual([foe(met).intent.name, foe(met).intent.open], ['thrown', 4]);
  const hurt = met.player().health - met.player().bleed;
  end(met);
  assert.ok(met.player().health >= hurt - 2, 'it did nothing');
  assert.equal(foe(met).intent.name, 'toss', 'and its pattern waited for it');
});

// ---------------------------------------------------------------- the heat

test('a stoke is stopped by hurting it enough that same turn, and it grows no hotter', () => {
  const at = showing(fight(['cinderling']), 'stoke');
  const { balk, rage } = foe(at).intent;
  const cool = patched(at, (d) => { d.enemies[0].hurt = balk; });
  assert.match(battleText.battleEnemies(cool)[0].intentText, /hurt enough/);
  assert.equal(of(end(cool), 'battleEnemyBalked').length, 1);
  assert.equal(foe(cool).rage, 0);
  const hot = patched(at, (d) => { d.enemies[0].hurt = balk - 1; });
  end(hot);
  assert.equal(foe(hot).rage, rage);
  assert.equal(foe(hot).hurt, 0, 'and it is counted afresh each turn');
});

test('the Kilnheart looses all its heat in one blow: its Rage twice over, and then none', () => {
  let b = patched(fight(['kilnheart']), (d) => { d.enemies[0].health = 100; d.enemies[0].rage = 6; });
  b = showing(b, 'vent');
  const { rage, attack, intent } = foe(b);
  assert.equal(b.previewIntent(1).total, damageOf(attack + rage * 2 + intent.more, 1));
  end(b);
  assert.equal(foe(b).rage, 0);
});

test('Embers: what falls bursts over you and over the others, and one can set off the next', () => {
  const b = patched(fight(['cinderling', 'cinderling', 'wolf']), (d) => { d.enemies[0].health = 1; d.enemies[0].rage = 3; d.enemies[1].health = 5; d.player.block = 2; });
  const { harm } = ENEMY_TYPES.cinderling.trait;
  const wolf = foe(b, 3).health;
  const shown = b.preview({ type: 'attack', target: 1 });
  const r = b.act({ type: 'attack', target: 1 });
  assert.deepEqual(of(r, 'battleEmbers').map((e) => [e.id, e.harm, e.blocked]), [[1, harm + 3, 2], [2, harm, 0]]);
  assert.equal(foe(b, 2).health, 0, 'the second went up with the first');
  assert.equal(foe(b, 3).health, wolf - harm - 3 - harm);
  assert.equal(shown.you.recoil, harm + 3 - 2 + harm, 'and it was shown');
  assert.equal(shown.foes[2].lethal, true);
});

for (const card of ['sparkShower', 'cleave', 'volley']) {
  test(`${card} skips a later target killed by Embers and awards its loot only once`, () => {
    // Cleave and Volley hit a primary target before their secondary strikes or splash.
    const all = card === 'sparkShower';
    const types = all ? ['cinderling', 'cinderling'] : ['wolf', 'cinderling', 'cinderling'];
    const harm = ENEMY_TYPES.cinderling.trait.harm;
    const b = fight(types.map(type => ({ type, health: 1 })), { health: 2 * harm + 1, cards: { [card]: 1 } });
    const loot = {};
    for (const e of b.enemies()) {
      for (const [id, n] of Object.entries(rollLoot(SEED, e))) loot[id] = (loot[id] ?? 0) + n;
    }
    const action = { type: 'card', index: 0, ...(all ? {} : { target: 1 }) };
    const shown = b.preview(action);
    const r = b.act(action);
    assert.ok(r.ok, r.reason);
    assert.deepEqual(of(r, 'battleEnemyDown').map(e => e.id), all ? [1, 2] : [1, 2, 3]);
    assert.deepEqual(of(r, 'battleEmbers').map(e => e.id), all ? [1, 2] : [2, 3]);
    assert.equal(foe(b, types.length).struck, 0);
    assert.deepEqual(b.loot(), loot);
    assert.deepEqual([shown.outcome, shown.you.health, shown.you.recoil], ['won', 1, 2 * harm]);
    assert.deepEqual([r.outcome, b.player().health], ['won', 1]);
  });
}

// ---------------------------------------------------------------- the dead

test('the unrested get up again once, unless a spell or a hit with enough to spare fells them', () => {
  const { over, back } = ENEMY_TYPES.wight.trait;
  const at = (health, cards = ['slash']) => patched(fight(['wight'], { attack: 10 }), (d) => { d.enemies[0].health = health; d.hand = cards; d.player.energy = 9; });
  const strike = foe(at(40)).health - (() => { const b = at(40); b.act({ type: 'card', index: 0, target: 1 }); return foe(b).health; })();
  let b = at(strike);
  const shown = b.preview({ type: 'card', index: 0, target: 1 }).foes[1];
  assert.deepEqual([shown.damage, shown.after, shown.lethal, shown.rises], [strike, back, false, true]);
  assert.match(battleText.sumLine(shown), /gets up again/);
  const r = b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(of(r, 'battleEnemyRises').length, 1);
  assert.equal(of(r, 'battleEnemyDown').length, 0);
  assert.deepEqual([foe(b).health, foe(b).intent.name], [back, 'rising']);
  assert.ok(!battleText.enemyTags(foe(b)).includes('Unrested'), 'it has no more of it');
  // The second time it stays down.
  b = patched(b, (d) => { d.enemies[0].health = 1; d.hand = ['slash']; d.player.energy = 9; d.played = 0; });
  assert.equal(b.act({ type: 'card', index: 0, target: 1 }).outcome, 'won');
  // Finished properly: enough to spare, or a spell.
  b = at(Math.max(1, strike - over));
  assert.equal(b.act({ type: 'card', index: 0, target: 1 }).outcome, 'won');
  b = at(1, ['spark']);
  assert.equal(b.act({ type: 'card', index: 0, target: 1 }).outcome, 'won');
});

test('a drain heals by what gets past your block, and never back over a phase', () => {
  let b = patched(fight(['wight']), (d) => { d.enemies[0].health = 10; });
  const blow = b.previewIntent(1).total;
  end(b);
  assert.equal(foe(b).health, 10 + blow);
  b = patched(fight(['wight']), (d) => { d.enemies[0].health = 10; d.player.block = 60; });
  end(b);
  assert.equal(foe(b).health, 10);
  const half = ENEMY_TYPES.barrowKing.health / 2;
  b = showing(patched(fight(['barrowKing']), (d) => { d.enemies[0].health = half - 2; }), 'reap');
  end(b);
  assert.ok(foe(b).health < half, 'hurt is hurt');
});

// ---------------------------------------------------------------- told, and saved

test('the first Chill, Spores and hold are each explained once, and impossible ones are not loaded', () => {
  for (const [status, key] of [['chill', 'chill'], ['spores', 'spores'], ['grip', 'held']]) {
    assert.deepEqual(hintsFor([{ type: 'battleAfflicted', status }]).map((h) => h.key), [key]);
  }
  const data = fight(['mirelurk']).serialize();
  for (const change of [(d) => { d.player.chill = CHILL_MOST + 1; }, (d) => { d.player.spores = -1; }, (d) => { d.enemies[0].grip = 1.5; }, (d) => { d.enemies[0].risen = true; }]) {
    const bad = JSON.parse(JSON.stringify(data));
    change(bad);
    assert.equal(restoreBattle(bad, SEED).ok, false);
  }
});

test('a lord goes by its name alone, anything else by its kind', () => {
  assert.deepEqual([theEnemy('wolf'), TheEnemy('wolf'), anEnemy('adder')], ['the wolf', 'The wolf', 'an adder']);
  assert.deepEqual([theEnemy('greymane'), TheEnemy('redHart'), theEnemy('redHart'), anEnemy('barrowKing')], ['Greymane', 'The Red Hart', 'the Red Hart', 'the Barrow King']);
});
