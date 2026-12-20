/**
 * Tests for Pass 1 feel, clarity, and risk/reward payoffs:
 *  - Surging tier boost and Breaking doubled supplies + extra choice in reward picks;
 *  - Battle pile inspection (sorted draw, reversed discard), status/affix tooltips,
 *    and combat juice timelines (lunges, bursts, parry, ward shatter, shake, fall);
 *  - Map sighting pings / floating chips and Mastery moment cards.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { createGame } from '../src/core/game.js';
import { hashInts } from '../src/core/rng.js';
import { bandItems, bandPickItems, bandPickExtra, bandRewardBonus } from '../src/systems/bands.js';
import { drawPick, pickSizeOf } from '../src/systems/rewards.js';
import { rewardTierOf } from '../src/systems/sites.js';
import { createBattle, NO_RULES } from '../src/systems/battle.js';
import { tagNote } from '../src/ui/battleText.js';
import { battleFx, effectsAt, soundsOf, FX } from '../src/ui/battleFx.js';
import { mapFxFromEvents, pruneMapFx } from '../src/render/mapFxArt.js';
import { momentOf, MOMENT_ORDER } from '../src/ui/worldFx.js';
import { SOUND_NAMES } from '../src/audio/sfx.js';

const world = createWorld('pass1-seed', 40);

function setWake(game, wake) {
  game.expedition.wake = wake;
  game.expedition.tally.peakWake = Math.max(game.expedition.tally.peakWake, wake);
}

test('Surging boosts site reward tier; Breaking doubles stackable pick supplies and adds an extra choice', () => {
  const game = createGame(world);
  const near = world.sanctuary;
  assert.equal(bandRewardBonus(game), 0);
  assert.equal(bandPickExtra(game), 0);
  assert.equal(rewardTierOf(game, { at: near }), 'inner');
  assert.equal(pickSizeOf(game, 'materials', 'inner'), 3);

  setWake(game, 75);
  assert.equal(bandRewardBonus(game), 1);
  assert.equal(rewardTierOf(game, { at: near }), 'mid');
  assert.equal(rewardTierOf(game, { at: near, travel: true }), 'inner', 'travel scenes keep their tier');
  assert.equal(rewardTierOf(game, { at: near, spoils: true }), 'inner', 'spoils keep their tier');

  setWake(game, 100);
  assert.equal(bandPickExtra(game), 1);
  assert.equal(pickSizeOf(game, 'materials', 'inner'), 4);
  assert.deepEqual(bandPickItems(game, { wood: 3, shortSword: 1 }), { wood: 6, shortSword: 1 }, 'stackables double, gear stays singular');
  // …but never past what can be carried (a healing item's `carry`), and never fewer than given.
  assert.deepEqual(bandPickItems(game, { healingPotion: 2, rations: 3, food: 2 }), { healingPotion: 3, rations: 4, food: 4 }, 'up to the carry: 3 potions, 4 rations');
  assert.deepEqual(bandPickItems(game, { healingPotion: 1 }), { healingPotion: 2 });
  assert.deepEqual(bandItems(game, { healingPotion: 3, stone: 2 }), { healingPotion: 3, stone: 4 }, 'a site’s find likewise');

  const quietGame = createGame(world);
  const hash = (n) => hashInts(42, n, 1, 0);
  const quietPick = drawPick(quietGame, 'materials', 'inner', hash);
  const breakPick = drawPick(game, 'materials', 'inner', hash);
  assert.equal(breakPick.length, quietPick.length + 1, 'Breaking adds one extra choice');
  const qItem = quietPick.find((c) => c.items);
  const itemKey = Object.keys(qItem.items)[0];
  const bItem = breakPick.find((c) => c.items && c.items[itemKey]);
  assert.ok(qItem && bItem, 'matching item choice present in both picks');
  assert.equal(bItem.items[itemKey], qItem.items[itemKey] * 2);
});

test('battle exposes sorted drawCards and newest-first discardCards, and tagNote explains statuses and affixes', () => {
  const b = createBattle({
    seedNumber: 9,
    origin: hex(2, 2),
    enemies: [{ id: 1, type: 'wolf', home: hex(4, 2) }],
    rules: { ...NO_RULES, halfHeal: [] },
    player: { health: 24, maxHealth: 24, attack: 4, defense: 1, cards: { slash: 4, brace: 4, rend: 4 }, pack: {} },
  });
  const draw = b.drawCards();
  assert.equal(draw.length, b.drawCount());
  const names = draw.map((c) => c.name);
  assert.deepEqual(names, [...names].sort((a, c) => a.localeCompare(c)), 'draw pile is sorted alphabetically');
  b.act({ type: 'endTurn' });
  const disc = b.discardCards();
  assert.equal(disc.length, b.discardCount());
  assert.equal(disc.length, 4);

  assert.match(tagNote('Exposed 2'), /Exposed:/);
  assert.match(tagNote('Block 5'), /Block:/);
  assert.match(tagNote('Ward 4'), /Ward:/);
  assert.match(tagNote('Warded +4'), /Warded:/);
  assert.match(tagNote('Vengeful ↩3'), /Vengeful:/);
});

test('battleFx emits lunges, impact bursts, parry, ward shatter, shake, and fallen sinks', () => {
  const events = [
    { type: 'battleStrike', id: 1, damage: 10, blocked: 2 },
    { type: 'battleEnemyAttack', id: 1, name: 'parry', damage: 3, blocked: 0 },
    { type: 'battleEnemyBroken', id: 2 },
    { type: 'battleEnemyDown', id: 1 },
  ];
  const fx = battleFx(events);
  const names = soundsOf(fx).map((s) => s.name);
  assert.ok(names.includes('heavy'));
  assert.ok(names.includes('shatter'));
  assert.ok(names.includes('parry'));
  for (const n of names) assert.ok(SOUND_NAMES.includes(n), n);

  const at0 = effectsAt(fx, 10);
  assert.equal(at0.lunges.length, 1);
  assert.equal(at0.lunges[0].who, 'player');
  assert.equal(at0.bursts[0].style, 'shatter');
  assert.ok(at0.shake > 0);

  const parryAt = fx.items.find((x) => x.kind === 'burst' && x.style === 'parry').at;
  const atParry = effectsAt(fx, parryAt + 10);
  assert.ok(atParry.bursts.some((b) => b.style === 'parry'));

  const brokenFloat = fx.items.find((x) => x.kind === 'float' && x.tone === 'break');
  assert.ok(brokenFloat && brokenFloat.text === 'Ward broken!');
  assert.ok(fx.items.some((x) => x.kind === 'fall' && x.who === 1));
  assert.ok(fx.duration >= FX.heavyPause + FX.float);
});

test('mapFxFromEvents creates sighting pings, gather/heal/hurt chips, and prunes expired items', () => {
  const items = mapFxFromEvents([
    { type: 'discovered', at: hex(4, 5) },
    { type: 'discovered', at: hex(4, 5) },
    { type: 'gathered', at: hex(2, 3), resource: 'wood', amount: 2 },
    { type: 'used', healed: 4 },
    { type: 'wakeHurt', damage: 2 },
    { type: 'attuned', at: hex(8, 1) },
  ], 1000, { playerAt: hex(1, 1) });
  assert.equal(items.filter((x) => x.kind === 'ping').length, 2, 'deduplicates pings on the same hex and includes attune');
  assert.ok(items.some((x) => x.kind === 'chip' && x.text === '+2 Wood'));
  assert.ok(items.some((x) => x.kind === 'chip' && x.text === '+4 HP'));
  assert.ok(items.some((x) => x.kind === 'chip' && x.text === '−2 HP'));
  assert.ok(items.some((x) => x.kind === 'chip' && x.text === 'Attuned'));
  assert.equal(pruneMapFx(items, 1500).length, items.length);
  assert.equal(pruneMapFx(items, 3000).length, 0);
});

test('momentOf celebrates technique mastery and rank-ups in gold', () => {
  assert.ok(MOMENT_ORDER.includes('mastery'));
  const m1 = momentOf([{ type: 'techniqueMastered', technique: 'rend' }]);
  assert.equal(m1.kind, 'mastery');
  assert.equal(m1.tone, 'gold');
  assert.equal(m1.title, 'Rend');
  const m2 = momentOf([{ type: 'masteryRanked', technique: 'rend', rank: 2 }]);
  assert.match(m2.kicker, /Rank II/);
  const m3 = momentOf([{ type: 'masteryRanked', technique: 'rend', rank: 3 }]);
  assert.match(m3.kicker, /Rank III/);
});
