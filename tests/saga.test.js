/**
 * The stones of the sanctuary's ring (systems/saga.js) and the words of coming home (ui/sagaText.js,
 * ui/sanctuaryText.js, ui/prologueText.js): six deeds read from what the game already holds, the gate's
 * road ahead, the voice of the place, the one thing to do next, and the opening of a new world.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAGA_IDS, sagaOf, sagaCount, nextStone, sealOf } from '../src/systems/saga.js';
import { STONES, stoneName, stoneInsight, sagaStrip, kindleCard, kindleMany, roadAhead, roadHeading, arrivalVoice, nextStep, departure } from '../src/ui/sagaText.js';
import { homeCard, RITE } from '../src/ui/sanctuaryText.js';
import { PROLOGUE, PROLOGUE_MIN_MS } from '../src/ui/prologueText.js';
import { GOAL } from '../src/ui/worldFx.js';
import { QUESTS } from '../src/systems/quests.js';
import { KEEPER_IDS } from '../src/data/enemies.js';
import { STONE_MARKS, STONE_IDS, SHADES, STATIONS, VIEW, sanctuarySceneMarkup } from '../src/render/sanctuaryScene.js';
import { createWorld } from '../src/world/world.js';
import { createGame } from '../src/core/game.js';
import { serializeGame } from '../src/systems/persistence.js';

/** A game as the stones read one: the quests done, and the keepers with how many have fallen. */
const gameWith = ({ quests = [], fallen = 0, keepers = KEEPER_IDS.length } = {}) => ({
  progress: { quests },
  enemies: { list: KEEPER_IDS.slice(0, keepers).map((type, i) => ({ type, site: { q: i, r: 0 }, health: i < fallen ? 0 : 100 })) },
});
const lit = (game) => sagaOf(game).filter((s) => s.lit).map((s) => s.id);

test('six stones, dark in a new world, each lit by its own deed', () => {
  assert.deepEqual(SAGA_IDS, ['home', 'guard', 'seal1', 'seal2', 'seal3', 'warden']);
  assert.deepEqual(sagaOf(gameWith()).map((s) => s.id), SAGA_IDS);
  assert.deepEqual(lit(gameWith()), []);
  assert.deepEqual(lit(gameWith({ quests: ['home'] })), ['home']);
  assert.deepEqual(lit(gameWith({ quests: ['guard', 'home'] })), ['home', 'guard']);
  assert.deepEqual(lit(gameWith({ fallen: 1 })), ['seal1']);
  assert.deepEqual(lit(gameWith({ fallen: 2, quests: ['seals'] })), ['seal1', 'seal2']);
  assert.deepEqual(lit(gameWith({ fallen: 3, quests: ['home', 'guard', 'seals', 'warden'] })), SAGA_IDS);
  assert.deepEqual([sealOf('seal2'), sealOf('home'), sealOf('seal9')], [2, 0, 0]);
});

test('a world with fewer keepers has fewer seal stones, and a save from before quests has none lit', () => {
  assert.deepEqual(sagaOf(gameWith({ keepers: 1, fallen: 1 })).map((s) => `${s.id}:${s.lit}`), ['home:false', 'guard:false', 'seal1:true', 'warden:false']);
  assert.deepEqual(lit({ progress: {}, enemies: { list: [] } }), []);
});

test('the stones are read, not kept: a real world shows them and its save holds nothing new', () => {
  const game = createGame(createWorld('ringstones', 20));
  const before = JSON.stringify(serializeGame(game, { savedAt: 't' }));
  const stones = sagaOf(game);
  assert.ok(stones.length >= 3 && stones.every((s) => !s.lit));
  assert.equal(JSON.stringify(serializeGame(game, { savedAt: 't' })), before);
  assert.ok(!before.includes('saga'));
});

test('counting the stones, and the next one to light', () => {
  const stones = sagaOf(gameWith({ quests: ['home'], fallen: 1 }));
  assert.deepEqual(sagaCount(stones), { lit: 2, of: 6 });
  assert.equal(nextStone(stones).id, 'guard');
  assert.equal(nextStone(sagaOf(gameWith({ fallen: 3, quests: ['home', 'guard', 'warden'] }))), null);
});

test('every stone has a name, a deed and its lines, and pays what its quest pays', () => {
  for (const id of SAGA_IDS) {
    const s = STONES[id];
    assert.ok(s.name && s.deed && s.lit && s.how, id);
    assert.ok(!/[.!]$/.test(s.deed), `${id}: a deed is an order with no full stop`);
    assert.equal(stoneName(id), s.name);
  }
  assert.equal(stoneInsight('home'), QUESTS.home.insight);
  assert.equal(stoneInsight('guard'), QUESTS.guard.insight);
  assert.equal(stoneInsight('seal1'), 0);
  assert.equal(stoneInsight('seal2'), QUESTS.seals.insight, 'the quest is done at the second seal');
  assert.equal(stoneInsight('seal3'), QUESTS.finalSeal.insight);
  assert.equal(stoneInsight('warden'), QUESTS.warden.insight);
});

test('the strip counts the stones in words', () => {
  assert.equal(sagaStrip(sagaOf(gameWith())).text, 'No stone lit yet');
  const two = sagaStrip(sagaOf(gameWith({ quests: ['home', 'guard'] })));
  assert.equal(two.text, '2 of 6 stones lit');
  assert.deepEqual(two.pips.map((p) => p.lit), [true, true, false, false, false, false]);
  assert.equal(two.pips[0].label, 'The Hearth-stone: lit');
  assert.equal(sagaStrip(sagaOf(gameWith({ fallen: 3, quests: ['home', 'guard', 'warden'] }))).text, 'Every stone is lit');
});

test('a stone lit is said once, and many at once in one card', () => {
  assert.deepEqual(kindleCard('guard'), { kicker: 'A stone is lit', title: 'The Blade-stone', line: STONES.guard.lit });
  assert.equal(kindleCard('nothing'), null);
  assert.equal(kindleMany(4).title, '4 stones are lit');
});

test('the road ahead: the next stone in full, with where the keeps lie; the rest in a line', () => {
  const keeps = [{ name: 'Stone-keeper', where: '38 hexes to the north-east' }];
  const road = roadAhead(sagaOf(gameWith({ quests: ['home', 'guard'] })), { keeps, pass: '157 hexes to the north-east' });
  assert.deepEqual(road.map((r) => r.state), ['lit', 'lit', 'next', 'dark', 'dark', 'dark']);
  assert.equal(road[0].text, STONES.home.lit);
  assert.equal(road[0].insight, 0, 'a lit stone has paid');
  assert.equal(road[2].text, STONES.seal1.how);
  assert.deepEqual(road[2].where, ['Stone-keeper: 38 hexes to the north-east']);
  assert.deepEqual(road[3].where, []);
  assert.equal(road[3].text, 'Fell a second keeper.');
  assert.equal(road[5].insight, QUESTS.warden.insight);
  // The stair is told where it lies only once it is the next thing.
  const last = roadAhead(sagaOf(gameWith({ quests: ['home', 'guard', 'seals'], fallen: 3 })), { pass: '157 hexes to the north-east' });
  assert.deepEqual(last.at(-1).where, ['The stair: 157 hexes to the north-east']);
  assert.match(roadHeading(sagaOf(gameWith({ quests: ['home'] }))).note, /^1 of 6 stones lit\. Next: beat the guard of a site\.$/);
  assert.match(roadHeading(sagaOf(gameWith({ fallen: 3, quests: ['home', 'guard', 'warden'] }))).note, /^Every stone/);
});

test('the voice of the place answers how the expedition went', () => {
  const r = { number: 3, outcome: 'returned', peakWake: 40 };
  assert.match(arrivalVoice(r, { first: true }), /^The fire is still burning/);
  assert.match(arrivalVoice({ ...r, outcome: 'defeated' }, { first: true }), /^You fell out there/);
  assert.match(arrivalVoice({ ...r, peakWake: 100 }), /breaking at your heels/);
  assert.match(arrivalVoice(r, { bests: new Set(['farthest']) }), /never been further/);
  assert.match(arrivalVoice(r, { bests: new Set(['places']) }), /long way round/);
  // The same report always says the same thing; a fall and a return never share a line.
  assert.equal(arrivalVoice(r), arrivalVoice({ ...r }));
  const said = new Set();
  for (let n = 1; n <= 12; n++) { said.add(arrivalVoice({ ...r, number: n })); assert.notEqual(arrivalVoice({ ...r, number: n }), arrivalVoice({ ...r, number: n, outcome: 'defeated' })); }
  assert.ok(said.size >= 3, 'plain returns vary');
  for (const line of said) assert.ok(line.length <= 110, line);
});

test('one thing to do next: a station just uncovered, then insight, the bench, the armoury, and last the gate', () => {
  const all = ['tent', 'workbench', 'stone', 'armoury', 'hearth', 'gate'];
  const ready = { learn: 2, research: 1, craft: 1, temper: 1 };
  assert.equal(nextStep(ready, { shown: all, fresh: 'armoury' }).station, 'armoury');
  assert.match(nextStep({}, { shown: all, fresh: 'workbench' }).text, /what it could make/);
  assert.match(nextStep({ craft: 1 }, { shown: all, fresh: 'workbench' }).text, /stands ready/);
  assert.deepEqual(nextStep(ready, { shown: all }), { station: 'stone', text: 'The stone will teach you: 2 things within reach.' });
  assert.equal(nextStep({ ...ready, learn: 0 }, { shown: all }).station, 'workbench');
  assert.equal(nextStep({ temper: 1 }, { shown: all }).station, 'armoury');
  // A station still in shadow is never pointed at.
  assert.equal(nextStep({ research: 3, temper: 1 }, { shown: ['tent', 'stone', 'hearth', 'gate'], next: 2 }).station, 'gate');
  assert.equal(nextStep({}, { shown: all, next: 5 }).text, 'Nothing more to do here. Expedition 5 waits at the gate.');
  assert.match(nextStep({ learn: 1 }, { shown: all }).text, /1 thing within reach/);
});

test('setting out names the expedition and the next stone', () => {
  assert.deepEqual(departure(2, sagaOf(gameWith({ quests: ['home'] }))), { kicker: 'Expedition 2', sub: 'The Blade-stone is dark. Beat the guard of a site.' });
  assert.match(departure(9, sagaOf(gameWith({ fallen: 3, quests: ['home', 'guard', 'warden'] }))).sub, /^Every stone is lit/);
});

test('the home card and the rite’s words', () => {
  assert.deepEqual(homeCard(4), { kicker: 'Before expedition 4', title: 'The sanctuary' });
  assert.equal(RITE.banked(111).title, '+111 insight');
  assert.equal(RITE.uncovered('workbench').title, 'The workbench');
  assert.equal(RITE.uncovered('armoury').title, 'The armoury');
  for (const ms of Object.values(RITE.ms)) assert.ok(ms >= 1500 && ms <= 4000);
});

test('the opening: a few short beats, the last of them the goal, and nothing the lore keeps back', () => {
  assert.ok(PROLOGUE.length >= 4 && PROLOGUE.length <= 6);
  assert.equal(PROLOGUE.at(-1).line, GOAL);
  assert.ok(PROLOGUE.at(-1).title);
  assert.equal(new Set(PROLOGUE.map((b) => b.shot)).size, PROLOGUE.length, 'each beat has its own picture');
  for (const b of PROLOGUE) {
    assert.ok(b.line.length <= 110, b.line);
    assert.ok(b.ms >= 3000 && b.ms > PROLOGUE_MIN_MS);
    // (data/lore.js: the names, the song and what lies under the land are found, not told.)
    assert.ok(!/Corran|Hale|warden|song|sing|hollow|forty/i.test(b.line), b.line);
  }
});

test('the scene cuts a mark for each stone given, lit or dark, and shades the stations not yet uncovered', () => {
  assert.deepEqual([...STONE_IDS].sort(), [...SAGA_IDS].sort());
  for (const [id, m] of Object.entries(STONE_MARKS)) {
    const [x, y] = m.at;
    assert.ok(x > 0 && x < VIEW.w && y > 0 && y < VIEW.h && m.d.startsWith('M'), id);
  }
  // The first two stones stand where a narrow screen (the middle 460 units of the scene) still shows them.
  for (const id of ['home', 'guard']) assert.ok(Math.abs(STONE_MARKS[id].at[0] - VIEW.w / 2) < 200, id);
  assert.deepEqual(STONE_MARKS.warden.at, [800, 365], 'the crown is round the great stone’s sun');
  const none = sanctuarySceneMarkup({});
  assert.ok(!none.includes('data-stone='));
  const some = sanctuarySceneMarkup({ saga: [{ id: 'home', lit: true }, { id: 'guard', lit: false }, { id: 'bogus', lit: true }], shaded: ['armoury'], fire: 0.5 });
  assert.match(some, /class="ss-stone-mark is-lit" data-stone="home"/);
  assert.match(some, /class="ss-stone-mark" data-stone="guard"/);
  assert.ok(!some.includes('bogus') && !some.includes('data-stone="seal1"'));
  assert.match(some, /class="ss-shade is-down" data-shade="armoury"/);
  assert.match(some, /class="ss-shade" data-shade="workbench"/);
  for (const id of Object.keys(SHADES)) assert.ok(STATIONS[id], id);
  // The fire stands taller as the Ledger fills, and never out of bounds.
  const size = (m) => Number(m.match(/--fire:([\d.]+)/)[1]);
  assert.ok(size(sanctuarySceneMarkup({ fire: 0 })) < size(sanctuarySceneMarkup({ fire: 1 })));
  assert.equal(size(sanctuarySceneMarkup({ fire: 9 })), size(sanctuarySceneMarkup({ fire: 1 })));
  assert.equal(size(sanctuarySceneMarkup({ fire: -3 })), size(sanctuarySceneMarkup({})));
});

test('a candle for each country’s lord, at the foot of the great stone, and a light for the Heart that is set', async () => {
  const { CANDLES, HEART_LIGHTS, HEART_AT } = await import('../src/render/sanctuaryScene.js');
  const { COUNTRIES } = await import('../src/data/countries.js');
  const { HEARTS } = await import('../src/data/anomalies.js');
  assert.deepEqual(Object.keys(CANDLES), COUNTRIES.map((c) => c.id), 'one candle a country, in the countries’ order');
  assert.deepEqual(Object.keys(HEART_LIGHTS).sort(), Object.keys(HEARTS).sort());
  const xs = Object.values(CANDLES).map(([x]) => x);
  assert.deepEqual(xs, [...xs].sort((a, b) => a - b));
  // All of them stand where a narrow screen still shows them, under the great stone.
  for (const [x, y] of Object.values(CANDLES)) assert.ok(x > 716 && x < 884 && y > 580 && y < 620);
  assert.equal(new Set(Object.values(CANDLES).map((c) => c[2])).size, COUNTRIES.length, 'each its own colour');
  assert.ok(HEART_AT[0] > 1000 && HEART_AT[0] < 1300);
  const m = sanctuarySceneMarkup({ candles: [{ country: 'greenwood', lit: true }, { country: 'gloamwood', lit: false }, { country: 'nowhere', lit: true }], heart: 'stillwater' });
  assert.match(m, /class="ss-candle is-lit" data-candle="greenwood"/);
  assert.match(m, /class="ss-candle" data-candle="gloamwood"/);
  assert.ok(!m.includes('nowhere') && !m.includes('data-candle="emberwood"'));
  assert.match(m, /data-heart="stillwater"/);
  assert.ok(!sanctuarySceneMarkup({ heart: 'bogus' }).includes('data-heart'));
  assert.ok(!sanctuarySceneMarkup({}).includes('data-candle='));
});

test('what a candle says, and the sounds of coming home and of the opening exist', async () => {
  const { candleCard, candleMany, candleTip, candleCount } = await import('../src/ui/sagaText.js');
  const { SOUND_NAMES, createSfx } = await import('../src/audio/sfx.js');
  assert.deepEqual(candleCard('Greymane', 'The Greenwood'), { kicker: 'A candle is lit', title: 'Greymane', line: 'The Greenwood lies calmer now. Steps there wake the land less.' });
  assert.equal(candleMany(3).title, '3 lords have fallen');
  assert.equal(candleTip('Greymane', 'The Greenwood'), 'Greymane, lord of the Greenwood: fallen');
  assert.deepEqual([candleCount(0), candleCount(1), candleCount(4)], ['', '1 lord fallen', '4 lords fallen']);
  for (const n of ['riteBank', 'stoneLit', 'uncover', 'candle', 'prologueBeat', 'prologueGoal']) assert.ok(SOUND_NAMES.includes(n), n);
  assert.equal(new Set(SOUND_NAMES).size, SOUND_NAMES.length);
  // Every name listed can be played (none is listed and not built).
  const node = () => new Proxy({}, { get: (_, k) => (k === 'connect' ? () => node() : typeof k === 'string' && /^(start|stop|setValueAtTime|exponentialRampToValueAtTime|linearRampToValueAtTime|setTargetAtTime)$/.test(k) ? () => {} : k === 'getChannelData' ? () => new Float32Array(8) : node()), set: () => true });
  const context = { currentTime: 0, sampleRate: 100, state: 'running', destination: node(), createGain: node, createOscillator: node, createBiquadFilter: node, createBufferSource: node, createBuffer: node };
  const sfx = createSfx({ context });
  for (const n of SOUND_NAMES) assert.equal(sfx.play(n), true, n);
});
