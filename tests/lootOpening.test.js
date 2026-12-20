/**
 * How a find is opened (ui/lootOpening.js): which picks come sealed, the rung
 * of the ladder each stands on, the order its choices come in, and its sounds.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FANFARE, LADDER, REVEAL, SEALED_HINT, fanfareOf, openingOf, openingSounds, stingOf, SEAL_TAP_SOUND } from '../src/ui/lootOpening.js';
import { choiceFace, pickView } from '../src/ui/eventText.js';
import { SOUND_NAMES } from '../src/audio/sfx.js';
import { gearKey, rarityOf } from '../src/data/items.js';
import { REWARD_POOL_IDS, DECK_POOL_IDS } from '../src/data/rewards.js';

const supplies = { kind: 'supplies' };
const card = (rarity) => ({ kind: 'card', card: { rarity } });
const gear = (rarity) => ({ kind: 'gear', rarity });
const relic = choiceFace({ relic: 'hollowCoin' }, {});

test('a choice stands on the rung of what it is', () => {
  assert.equal(fanfareOf(supplies), 'common');
  assert.equal(fanfareOf(gear('rare')), 'rare');
  assert.equal(fanfareOf(gear('legendary')), 'legendary');
  assert.equal(fanfareOf(card('uncommon')), 'uncommon');
  assert.equal(fanfareOf(card(undefined)), 'common');
  assert.deepEqual([relic.kind, relic.rarity, relic.tag, fanfareOf(relic)], ['relic', 'epic', 'Epic relic', 'epic']);
  assert.equal(fanfareOf({ kind: 'room' }), 'common');
  assert.equal(fanfareOf(null), 'common');
});

test('a cache and a reliquary come sealed neutrally, climbing to the rarity inside when opened', () => {
  const o = openingOf('cache', [supplies, card('common'), gear('epic')]);
  assert.equal(o.sealed, true);
  assert.equal(o.box, 'strongbox');
  assert.equal(o.tier, 'epic');
  assert.equal(o.taps, 1);
  assert.equal(o.word, 'Epic');
  assert.equal(o.hint, SEALED_HINT, 'sealed hint stays neutral and never spoils the rarity');
  assert.deepEqual(o.climb.map((s) => s.tier), ['common', 'uncommon', 'rare', 'epic']);
  assert.ok(o.climbMs > 0 && o.rattle > 0, 'an epic climbs then rattles before opening');
  assert.equal(o.guarded, true);

  const plain = openingOf('cache', [supplies, card('common'), gear('common')]);
  assert.equal(plain.sealed, true, 'a plain cache is still a box to open');
  assert.equal(plain.tier, 'common');
  assert.equal(plain.word, '');
  assert.deepEqual(plain.climb.map((s) => s.tier), ['common']);
  assert.equal(plain.guarded, false, 'and never holds a tap up');

  const r = openingOf('reliquary', [relic, relic, card('common')]);
  assert.deepEqual([r.box, r.tier, r.word], ['reliquary', 'epic', 'Epic']);

  const leg = openingOf('cache', [supplies, gear('legendary')]);
  assert.deepEqual(leg.climb.map((s) => s.tier), ['common', 'uncommon', 'rare', 'epic', 'legendary']);
});

test('the rarer the find, the longer its opening', () => {
  const total = (rarity) => { const o = openingOf('cache', [supplies, card('common'), gear(rarity)]); return o.climbMs + o.rattle + o.hold + o.total; };
  const times = FANFARE.map(total);
  for (let i = 1; i < times.length; i++) assert.ok(times[i] > times[i - 1], `${FANFARE[i]} is longer than ${FANFARE[i - 1]}`);
  assert.ok(times[0] < 1000, `a plain cache is quick (${times[0]} ms)`);
  assert.ok(times[4] < 5000, `a legendary is not endless (${times[4]} ms)`);
});

test('the choices come in plainest first, the best last and after a pause', () => {
  const o = openingOf('cache', [gear('rare'), supplies, card('uncommon')]);
  assert.deepEqual(o.order.map((x) => x.index), [1, 2, 0]);
  assert.deepEqual(o.order.map((x) => x.best), [false, false, true]);
  assert.equal(o.order[0].at, 0);
  assert.equal(o.order[1].at, REVEAL.step);
  assert.equal(o.order[2].at, 2 * REVEAL.step + LADDER.rare.last);
  assert.equal(o.total, o.order[2].at + REVEAL.rise);
  // Two alike keep the order they are offered in.
  assert.deepEqual(openingOf('reliquary', [relic, relic, card('common')]).order.map((x) => x.index), [2, 0, 1]);
  // One choice comes in at once.
  assert.equal(openingOf('cache', [gear('epic')]).order[0].at, 0);
});

test('a satchel and materials have no box, and only a better find is revealed', () => {
  assert.equal(openingOf('satchel', [supplies, supplies, card('common')]), null);
  assert.equal(openingOf('materials', [supplies, supplies, supplies]), null);
  const o = openingOf('satchel', [supplies, supplies, card('rare')]);
  assert.deepEqual([o.sealed, o.box, o.tier, o.taps, o.hold, o.title, o.hint], [false, null, 'rare', 0, 0, null, null]);
  assert.deepEqual(openingSounds(o), [{ at: 0, name: 'lootRare' }]);
});

test('a deck pick, a way on and an empty pick are never opened', () => {
  for (const pool of [...DECK_POOL_IDS, 'rooms', 'master']) assert.equal(openingOf(pool, [gear('legendary')]), null, pool);
  for (const pool of REWARD_POOL_IDS) assert.equal(openingOf(pool, []), null, pool);
});

test('an opening is heard: climb ticks, rattle, the lid giving, then what is inside, and every sound exists', () => {
  const sounds = (rarity) => openingSounds(openingOf('cache', [supplies, gear(rarity)]));
  const common = openingOf('cache', [supplies, gear('common')]);
  assert.deepEqual(openingSounds(common), [{ at: common.climbMs, name: 'sealBreak' }]);
  assert.deepEqual(sounds('rare').map((s) => s.name), ['sealTap', 'sealTap', 'sealRattle', 'sealBreak', 'lootRare']);
  const epicO = openingOf('cache', [supplies, gear('epic')]);
  const epic = openingSounds(epicO);
  assert.deepEqual(epic.map((s) => s.name), ['sealTap', 'sealTap', 'sealTap', 'sealRattle', 'sealBreak', 'lootEpic']);
  assert.equal(epic[4].at, epicO.climbMs + epicO.rattle, 'the lid opens when the climb and rattle end');
  assert.deepEqual(openingSounds(null), []);
  for (const r of FANFARE) for (const s of sounds(r)) assert.ok(SOUND_NAMES.includes(s.name), s.name);
  assert.ok(SOUND_NAMES.includes(SEAL_TAP_SOUND));
  assert.deepEqual(FANFARE.map(stingOf), [null, null, 'lootRare', 'lootEpic', 'lootLegend']);
});

test('the pick in front of the player says how it is opened', () => {
  const ctx = { known: () => true, charges: () => 1, pouchFull: false };
  const best = gearKey('maul', ['rending']); // a rider: a rare piece
  assert.equal(rarityOf(best), 'rare');
  const cache = pickView({ pool: 'cache', choices: [{ items: { rations: 2 } }, { card: 'smokeBomb' }, { items: { [best]: 1 } }] }, ctx);
  assert.equal(cache.opening.sealed, true);
  assert.equal(cache.opening.tier, 'rare');
  assert.equal(cache.opening.order.at(-1).index, 2, 'the gear comes in last');
  assert.equal(cache.title, 'Choose one', 'its own title is for when it is open');

  const satchel = pickView({ pool: 'satchel', spoils: true, choices: [{ items: { rations: 2 } }, { items: { herbs: 3 } }] }, ctx);
  assert.equal(satchel.opening, undefined);
  const technique = pickView({ pool: 'cut', choices: [] }, ctx);
  assert.equal(technique.opening, undefined);
});
