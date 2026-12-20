import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createWorld } from '../src/world/world.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { createCombatReactions, startBattle, fromBattleAction } from '../src/systems/battleFlow.js';
import { hexNeighbors } from '../src/world/hex.js';
import { WORLD } from '../src/data/expeditionTuning.js';
import { TROPHIES } from '../src/data/trophies.js';
import { COUNTRIES } from '../src/data/countries.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { RELICS } from '../src/data/relics.js';
import { rarityOf } from '../src/data/items.js';
import { gearCounts, gearGained } from '../src/ui/gearNews.js';
import { FANFARE, LADDER, REVEAL, openingOf } from '../src/ui/lootOpening.js';
import { momentOf } from '../src/ui/worldFx.js';
import {
  TAKE, TAKE_AFTER, FLY_MS, TAKEN_MS, TROPHIES_HEADING, beatOf, gearSpoil, relicSpoil, sampleSpoil, spoilsOf, trophyRows, trophySpoil,
} from '../src/ui/spoils.js';
import { TROPHY_ART_IDS, trophyIcon, trophyImage } from '../src/ui/trophyArt.js';

const relicId = Object.keys(RELICS)[0];

test('recovered gear and relics do not announce themselves as new loot', () => {
  const events = [
    { type: 'remainsRecovered', items: { huntingKnife: 1 }, equipped: ['huntingKnife'] },
    { type: 'remainsRecovered', items: { huntingKnife: 1 }, relics: [relicId] },
    { type: 'relicFound', poi: 'remains', relic: relicId, slotted: true },
  ];
  assert.deepEqual(spoilsOf(events), []);
  assert.deepEqual(gearGained({}, { huntingKnife: 2 }, events), []);
  const fresh = gearGained({}, { huntingKnife: 3 }, events);
  assert.deepEqual(fresh.map((g) => [g.id, g.count]), [['huntingKnife', 1]]);
});
const won = { type: 'battleEnded', outcome: 'won', loot: {} };
const slain = { type: 'lordSlain', enemy: 'greymane', country: 'greenwood', insight: 40, won: 1, of: 7 };

test('a lord’s trophy is held up at the top of the ladder, in the game’s words', () => {
  const [s] = spoilsOf([slain, won]);
  assert.deepEqual(s, {
    kind: 'trophy', id: 'greymane', tier: 'legendary', crown: true,
    kicker: 'Greymane has fallen', rank: 'Trophy · always active · no slot needed', title: 'Greymane’s Pelt',
    line: 'Creatures notice you from one hex closer.', also: '+40 insight, banked · 1 of 7 lords',
  });
  assert.equal(s.tier, FANFARE[FANFARE.length - 1]);
  for (const c of COUNTRIES) {
    const t = trophySpoil({ enemy: c.lord, insight: 80, won: 2, of: COUNTRIES.length });
    assert.equal(t.title, TROPHIES[c.lord].name);
    assert.match(t.rank, /always active · no slot needed/);
    assert.equal(t.line, TROPHIES[c.lord].about);
    assert.ok(t.kicker.startsWith(ENEMY_TYPES[c.lord].name));
    for (const text of [t.kicker, t.rank, t.title, t.line, t.also]) assert.ok(!/undefined|NaN|!/.test(text), text);
  }
});

test('nothing is held up unless a fight was won, and nothing for a fight that left only supplies', () => {
  assert.deepEqual(spoilsOf([]), []);
  assert.deepEqual(spoilsOf([slain]), [], 'no fight ended');
  assert.deepEqual(spoilsOf([slain, { type: 'battleEnded', outcome: 'fled', loot: {} }]), []);
  assert.deepEqual(spoilsOf([{ type: 'battleEnded', outcome: 'won', loot: { food: 2 } }]), []);
});

test('the Hound’s relic is held up as an epic, and says whether it was slotted', () => {
  const events = [{ type: 'houndSlain', relic: relicId, wake: 10 }, { type: 'relicFound', relic: relicId, slotted: true, from: 'hound' }, won];
  const [s] = spoilsOf(events);
  assert.deepEqual([s.kind, s.id, s.tier, s.kicker, s.rank, s.title, s.also], ['relic', relicId, 'epic', 'The Hound is dead', 'Epic relic', RELICS[relicId].name, 'Automatically equipped and active']);
  assert.equal(s.line, `${RELICS[relicId].upside} Catch: ???`);
  const known = spoilsOf(events, { relicKnown: () => true })[0];
  assert.equal(known.line, `${RELICS[relicId].upside} Catch: ${RELICS[relicId].catch}`);
  const carried = relicSpoil({ relic: relicId, slotted: false });
  assert.deepEqual([carried.kicker, carried.also], ['Relic found', 'Inactive. All slots full. Swap relics in your Pack.']);
});

test('gear a fight dropped is held up on the rung of its rarity; gear chosen from a pick is not', () => {
  const gear = [{ id: 'huntingKnife', name: 'Hunting knife', rarity: 'rare', count: 1 }];
  const [s] = spoilsOf([won], { gear });
  assert.deepEqual([s.kind, s.id, s.tier, s.kicker, s.rank, s.also], ['gear', 'huntingKnife', 'rare', 'After the fight', 'Rare gear · Weapon', 'In your pack']);
  assert.equal(s.title, 'Hunting knife');
  assert.equal(gearSpoil({ id: 'huntingKnife', name: 'Hunting knife', rarity: 'common', count: 2 }).rank, 'Gear · Weapon');
  assert.equal(gearSpoil({ id: 'huntingKnife', name: 'Hunting knife', rarity: 'common', count: 2 }).title, 'Hunting knife ×2');
  assert.deepEqual(spoilsOf([won, { type: 'rewardPicked', choice: 0 }], { gear }), []);
});

test('several are shown the greatest first, and the supplies taken are told under the first', () => {
  const gear = [{ id: 'huntingKnife', name: 'Hunting knife', rarity: 'legendary', count: 1 }, { id: 'huntingKnife', name: 'Hunting knife', rarity: 'common', count: 1 }];
  const all = spoilsOf([{ type: 'relicFound', relic: relicId, slotted: false }, { type: 'battleEnded', outcome: 'won', loot: { food: 3, huntingKnife: 1 } }, slain], { gear });
  assert.deepEqual(all.map((s) => `${s.kind}:${s.tier}`), ['trophy:legendary', 'relic:epic', 'gear:legendary', 'gear:common']);
  assert.equal(all[0].more, 'Also taken: 3 food');
  assert.ok(all.slice(1).every((s) => s.more === undefined));
});

test('the beat: the light climbs the ladder to its rung, it rises, and only then can it be taken', () => {
  const trophy = beatOf(sampleSpoil('trophy', 'greymane'));
  assert.deepEqual(trophy.climb.map((c) => c.tier), [...FANFARE]);
  assert.ok(trophy.climb.every((c, i, a) => i === 0 || c.at > a[i - 1].at));
  assert.ok(trophy.revealAt > trophy.climb.at(-1).at);
  assert.equal(trophy.readyAt, trophy.revealAt + REVEAL.rise + TAKE_AFTER);
  assert.ok(trophy.readyAt < 2600, 'it is not long before it can be taken');
  assert.deepEqual(trophy.sounds.at(-1), { name: LADDER.legendary.sting, at: trophy.revealAt });
  assert.equal(trophy.sounds.filter((s) => s.name === 'sealTap').length, FANFARE.length - 1);
  // The same holds as a legendary box's seam (ui/lootOpening.js).
  const box = openingOf('cache', [{ kind: 'gear', rarity: 'legendary' }]);
  assert.equal(trophy.revealAt, box.climbMs);
  // Each rung climbs less far and is sooner there.
  const at = FANFARE.map((tier) => beatOf({ kind: 'gear', tier }).revealAt);
  assert.ok(at.every((t, i) => i === 0 || t > at[i - 1]));
  const common = beatOf({ kind: 'gear', tier: 'common' });
  assert.deepEqual(common.sounds, [{ name: 'gear', at: common.revealAt }]);
  assert.deepEqual(beatOf({ kind: 'gear', tier: 'rare' }).sounds.slice(-2).map((s) => s.name), ['gear', 'lootRare']);
  assert.equal(beatOf({ kind: 'relic', tier: 'epic' }).sounds.at(-1).name, 'lootEpic');
});

test('with reduced motion it is simply there: no climb, its sound at once, and still not taken by the tap that closed the fight', () => {
  const still = beatOf(sampleSpoil('trophy', 'greymane'), { motion: false });
  assert.deepEqual(still.climb, []);
  assert.equal(still.revealAt, 0);
  assert.equal(still.readyAt, TAKE_AFTER);
  assert.deepEqual(still.sounds, [{ name: 'lootLegend', at: 0 }]);
  assert.ok(TAKE_AFTER >= 300);
  assert.ok(FLY_MS < TAKEN_MS);
});

test('a sample to look at with no fight: a trophy, a relic, a piece of gear, or nothing', () => {
  assert.equal(sampleSpoil('trophy', 'greymane').title, 'Greymane’s Pelt');
  assert.equal(sampleSpoil('relic', relicId).kind, 'relic');
  assert.equal(sampleSpoil('gear', 'huntingKnife').tier, rarityOf('huntingKnife'));
  for (const [kind, id] of [['trophy', 'wolf'], ['relic', 'nothing'], ['gear', 'food'], ['card', 'slash']]) assert.equal(sampleSpoil(kind, id), null);
  assert.equal(TAKE, 'Take');
});

test('the Pack’s trophies: those held, in the order they fell, the newest tagged', () => {
  assert.deepEqual(trophyRows([]), []);
  assert.deepEqual(trophyRows(undefined), []);
  assert.deepEqual(trophyRows(['oldSallow', 'nobody', 'greymane'], (id) => id === 'greymane'), [
    { id: 'oldSallow', name: 'Sallow’s Heartwood', about: '+6 maximum health.', isNew: false },
    { id: 'greymane', name: 'Greymane’s Pelt', about: 'Creatures notice you from one hex closer.', isNew: true },
  ]);
  assert.ok(!/!/.test(TROPHIES_HEADING));
});

test('every trophy has a picture of its own', () => {
  assert.deepEqual([...TROPHY_ART_IDS].sort(), Object.keys(TROPHIES).sort());
  const seen = new Set();
  for (const id of TROPHY_ART_IDS) {
    const svg = trophyIcon(id);
    assert.ok(svg.length > 200 && !/undefined|NaN/.test(svg), id);
    seen.add(svg);
    const url = trophyImage(id);
    assert.ok(url && existsSync(new URL(url)), `${id} has a painted trophy icon`);
  }
  assert.equal(seen.size, TROPHY_ART_IDS.length);
  assert.ok(trophyIcon('nobody').length > 0);
});

test('Greymane, killed in a real fight: her pelt and the piece she dropped are held up, and neither is left to a title over the map', () => {
  const world = createWorld('everwake', WORLD.radius);
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const lord = game.enemies.list.find((e) => e.type === 'greymane');
  const stand = hexNeighbors(lord.position).find((h) => world.isWalkable(h) && !game.enemies.at(h) && !world.poiAt(h));
  game.player.position = { q: stand.q, r: stand.r };
  game.memory.observe(stand, 4);
  lord.health = 1;
  startBattle(game, [lord]);
  const before = gearCounts(game.player.inventory);
  const r = turns.perform(game, fromBattleAction(game.battle.options().find((o) => o.type === 'attack')));
  assert.ok(r.ok && !game.battle, 'the blow ends it');
  const gear = gearGained(before, gearCounts(game.player.inventory));
  const held = spoilsOf(r.events, { gear });
  assert.equal(held[0].kind, 'trophy');
  assert.equal(held[0].title, 'Greymane’s Pelt');
  assert.deepEqual(held.slice(1).map((s) => s.kind), gear.map(() => 'gear'));
  // What is left for the title over the map is the country's news, not the trophy's name.
  const m = momentOf(r.events, { gear: [] });
  assert.deepEqual([m.kind, m.title], ['lord', 'The Greenwood grows calm']);
});

test('every hunt relic shows its effect and the equipped pair, including when full', () => {
  for (const [id, def] of Object.entries(RELICS)) {
    const [first, second] = Object.keys(RELICS).filter((key) => key !== id);
    for (const slotted of [true, false]) {
      const pair = [first, slotted ? id : second];
      const relics = pair.map((id) => ({ id, slotted: true }));
      if (!slotted) relics.push({ id, slotted });
      const [, pickup] = spoilsOf([slain, won, { type: 'relicFound', relic: id, slotted }], { relics });
      assert.equal(pickup.title, def.name);
      assert.ok(pickup.line.includes(def.upside));
      assert.match(pickup.also, slotted ? /^Automatically equipped/ : /^Inactive/);
      assert.equal(pickup.also.split('\n')[1], 'Equipped · ' + pair.map((key) => RELICS[key].name).join(' + '));
    }
  }
});

test('Twin Fang gets its own reveal even outside combat with no extra gear reveal', () => {
  const found = { type: 'relicFound', relic: 'twinFang', slotted: true };
  const results = spoilsOf([found, { type: 'rewardPicked' }], { gear: [{ id: 'huntingKnife' }] });
  assert.equal(results.length, 1);
  const [s] = results;
  assert.equal(s.title, 'Twin Fang');
  assert.equal(s.kicker, 'Relic found');
  assert.match(s.also, /Automatically equipped/);
  assert.match(s.line, /strikes twice/);
  assert.match(s.line, /Catch: [?]{3}/);
  assert.ok(spoilsOf([found], { relicKnown: () => true })[0].line.includes(RELICS.twinFang.catch));
});
