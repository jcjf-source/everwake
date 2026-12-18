/**
 * What a turn out on the map sounds like, and the moment it holds (ui/worldFx.js).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stepSound, worldSounds, momentOf, MOMENT_ORDER, GOAL, GOAL_MOMENT } from '../src/ui/worldFx.js';
import { SOUND_NAMES } from '../src/audio/sfx.js';
import { TERRAIN } from '../src/data/terrain.js';

const names = (list) => list.map((s) => s.name);

test('recovering a relic skips the discovery chime', () => {
  const sounds = worldSounds({ type: 'recoverRemains' }, [{ type: 'relicFound', poi: 'remains' }]);
  assert.ok(!names(sounds).includes('relic'));
});

test('a step sounds like the ground it lands on, and every terrain has a footfall', () => {
  assert.equal(stepSound('grassland'), 'stepSoft');
  assert.equal(stepSound('forest'), 'stepSoft');
  assert.equal(stepSound('rocky'), 'stepHard');
  assert.equal(stepSound('mountains'), 'stepHard');
  assert.equal(stepSound('shallowWater'), 'stepWet');
  assert.equal(stepSound(null), 'stepSoft');
  for (const id of Object.keys(TERRAIN)) assert.ok(SOUND_NAMES.includes(stepSound(id)), id);
});

test('a plain step is one footfall, on alternate feet', () => {
  const a = worldSounds({ type: 'move' }, [{ type: 'moved' }], { terrain: 'grassland', turn: 4 });
  const b = worldSounds({ type: 'move' }, [{ type: 'moved' }], { terrain: 'grassland', turn: 5 });
  assert.deepEqual(a, [{ name: 'stepSoft', at: 0, variant: 4 }]);
  assert.notEqual(a[0].variant % 2, b[0].variant % 2);
});

test('what a turn brings is heard once each, after the footfall', () => {
  const events = [
    { type: 'moved' },
    { type: 'discovered', name: 'Old Well' },
    { type: 'discovered', name: 'Cairn' },
    { type: 'wakeBand', band: 'restless', index: 2 },
    { type: 'tierEntered', name: 'Mid Wilds', index: 1 },
  ];
  const list = worldSounds({ type: 'move' }, events, { terrain: 'hills', turn: 1 });
  assert.deepEqual(names(list), ['stepHard', 'sight', 'band', 'tier']);
  assert.ok(list.slice(1).every((s) => s.at > 0), 'the news comes after the step');
  assert.equal(list.find((s) => s.name === 'band').variant, 2, 'the band tolls by how far it has risen');
});

test('every sound it can ask for is one the synth has', () => {
  const every = [
    'gathered', 'discovered', 'leadRevealed', 'interacted', 'eventResolved', 'cardFound', 'relicFound', 'wakeBand',
    'tierEntered', 'enemyDetected', 'wakeHurt', 'used', 'campMade', 'returned', 'probed', 'houndCame', 'passOpened',
    'setOut', 'defeated',
  ].map((type) => ({ type }));
  every.push({ type: 'anomalyMire', damage: 2 }, { type: 'rewardPicked', choice: 0 });
  for (const terrain of ['grassland', 'rocky', 'shallowWater']) {
    for (const s of worldSounds({ type: 'move' }, every, { terrain, kept: 1 })) {
      assert.ok(SOUND_NAMES.includes(s.name), s.name);
      assert.ok(Number.isFinite(s.at) && s.at >= 0 && Number.isInteger(s.variant));
    }
  }
  // ...and each of those events is heard as something.
  // (The Hound's coming is two: the low note, then its howl.)
  for (const e of every) assert.equal(worldSounds(null, [e]).length, e.type === 'houndCame' ? 2 : 1, e.type);
});

test('a relic found is the relic sound alone, and a pick left is silent', () => {
  const found = worldSounds({ type: 'eventPick' }, [{ type: 'rewardPicked', choice: 1 }, { type: 'relicFound', relic: 'ironSeed' }]);
  assert.deepEqual(names(found), ['relic']);
  assert.deepEqual(worldSounds({ type: 'eventPick' }, [{ type: 'rewardPicked', choice: null }]), []);
  assert.deepEqual(worldSounds({ type: 'move' }, [{ type: 'anomalyMire', damage: 0 }], { terrain: 'sand' }).map((s) => s.name), ['stepSoft']);
});

test('something kept for good has its own sound', () => {
  assert.deepEqual(names(worldSounds({ type: 'interact' }, [{ type: 'interacted' }], { kept: 1 })), ['open', 'kept']);
  assert.deepEqual(names(worldSounds({ type: 'interact' }, [{ type: 'interacted' }], { kept: 0 })), ['open']);
  assert.deepEqual(names(worldSounds({ type: 'interact' }, [{ type: 'interacted' }], { kept: -3 })), ['open']);
});

test('in a fight only the news about the expedition is left to the map, after the blow', () => {
  const events = [{ type: 'battleWon' }, { type: 'cardFound' }, { type: 'wakeBand', index: 3 }, { type: 'relicFound' }, { type: 'defeated' }];
  const list = worldSounds({ type: 'battlePlay' }, events, { inBattle: true, kept: 1 });
  assert.deepEqual(names(list).sort(), ['band', 'kept', 'relic']);
  assert.ok(list.every((s) => s.at >= 500));
});

test('a fall on the road is heard; a fall in a fight has been heard already', () => {
  assert.deepEqual(names(worldSounds({ type: 'wait' }, [{ type: 'wakeHurt' }, { type: 'defeated' }])), ['hurt', 'lose']);
  assert.deepEqual(names(worldSounds({ type: 'eventChoose' }, [{ type: 'battleDefeated' }, { type: 'defeated' }])), []);
});

test('most turns hold no moment', () => {
  assert.equal(momentOf([]), null);
  assert.equal(momentOf([{ type: 'moved' }, { type: 'discovered' }, { type: 'gathered' }]), null);
  // The first two bands are told by the readout alone.
  assert.equal(momentOf([{ type: 'wakeBand', band: 'stirring', index: 1 }]), null);
});

test('the moments: a tier, a band that bites, a Wakestorm, the Hound, the pass, a waystone, setting out', () => {
  const tier = momentOf([{ type: 'tierEntered', name: 'Deep Frontier', index: 2 }]);
  assert.deepEqual(tier, { kind: 'tier', kicker: 'You cross into', title: 'The Deep Frontier', tone: 'plain' });
  const first = momentOf([{ type: 'tierEntered', name: 'Mid Wilds', index: 1 }], { firstTier: true });
  assert.equal(first.tone, 'gold');
  assert.match(first.kicker, /ever/);
  assert.equal(momentOf([{ type: 'wakeBand', band: 'breaking', index: 4 }]).tone, 'danger');
  assert.equal(momentOf([{ type: 'wakeBand', band: 'restless', index: 2 }]).kind, 'band');
  assert.match(momentOf([{ type: 'wakestormWarned', left: 6 }]).kicker, /6 turns/);
  assert.match(momentOf([{ type: 'wakestormWarned', left: 1 }]).kicker, /1 turn$/);
  assert.equal(momentOf([{ type: 'wakestormStruck', shelter: true, damage: 0 }]).tone, 'wake');
  assert.match(momentOf([{ type: 'wakestormStruck', shelter: false, damage: 7 }]).kicker, /7 health/);
  // The Hound's coming is held over the map (ui/houndBeat.js), not a title that passes; its death is one, with a line to read.
  assert.equal(momentOf([{ type: 'houndCame' }]), null);
  assert.equal(momentOf([{ type: 'wakeBand', band: 'breaking', index: 4 }, { type: 'houndCame' }]).kind, 'band', 'the Wake breaking is told once the Hound has been');
  assert.equal(momentOf([{ type: 'houndSlain' }]).tone, 'gold');
  assert.equal(momentOf([{ type: 'houndSlain' }]).title, 'The Hound is dead');
  assert.equal(momentOf([{ type: 'houndSlain' }]).line, 'Nothing hunts you now.');
  assert.equal(momentOf([{ type: 'passOpened' }]).kind, 'pass');
  assert.match(momentOf([{ type: 'attuned', name: 'Hollow Waystone' }]).title, /Hollow Waystone/);
  assert.equal(momentOf([{ type: 'setOut', number: 3 }]).title, 'Expedition 3');
  assert.match(momentOf([{ type: 'setOut', number: 4, from: { q: 1, r: 2 } }]).kicker, /waystone/);
});

test('a new world\'s goal is a moment of its own, the lightest, and no turn brings it', () => {
  assert.equal(GOAL, 'Find the way down');
  assert.deepEqual(GOAL_MOMENT, { kind: 'goal', kicker: '', title: GOAL, tone: 'gold' });
  assert.equal(MOMENT_ORDER.at(-1), 'goal', 'anything a turn brings takes its place');
  // Setting out again is told as its expedition, never as the goal.
  assert.equal(momentOf([{ type: 'setOut', number: 2 }]).title, 'Expedition 2');
  assert.notEqual(momentOf([{ type: 'setOut', number: 1 }]).kind, 'goal');
});

test('when a turn holds several, the weightiest is the one shown', () => {
  const both = momentOf([{ type: 'wakeBand', band: 'surging', index: 3 }, { type: 'tierEntered', name: 'Mid Wilds', index: 1 }]);
  assert.equal(both.kind, 'tier');
  assert.equal(momentOf([{ type: 'tierEntered', name: 'Mid Wilds', index: 1 }, { type: 'houndSlain' }]).kind, 'hound');
  assert.equal(momentOf([{ type: 'setOut', number: 2 }, { type: 'wakestormWarned', left: 5 }]).kind, 'wakestorm');
  // Every kind a moment can be has a place in the order.
  const kinds = ['passOpened', 'wakestormWarned', 'houndSlain', 'tierEntered', 'attuned', 'setOut']
    .map((type) => momentOf([{ type, name: 'x', number: 1, left: 2 }]).kind);
  kinds.push(momentOf([{ type: 'wakeBand', band: 'restless' }]).kind);
  for (const k of kinds) assert.ok(MOMENT_ORDER.includes(k), k);
});

test('gear a turn brings: its own sound in place of the reward notes, and a title for a rare piece or better', async () => {
  const { gearCounts, gearGained } = await import('../src/ui/gearNews.js');
  const { ITEM_IDS, rarityOf, itemDef } = await import('../src/data/items.js');
  const gearIds = ITEM_IDS.filter((id) => rarityOf(id));
  const common = gearIds.find((id) => rarityOf(id) === 'common');
  const rare = gearIds.find((id) => ['rare', 'epic', 'legendary'].includes(rarityOf(id)));
  assert.ok(common && rare);
  const supply = ITEM_IDS.find((id) => !rarityOf(id));
  const before = gearCounts({ items: { [common]: 1, [supply]: 3 }, equipped: { weapon: common, armor: null } });
  assert.deepEqual(before, { [common]: 2 }, 'carried and worn, and only gear');
  // Wearing a piece moves it: nothing gained.
  assert.deepEqual(gearGained(before, gearCounts({ items: { [supply]: 5 }, equipped: { weapon: common, armor: common } })), []);
  const gained = gearGained(before, gearCounts({ items: { [common]: 2, [rare]: 1 }, equipped: { weapon: common } }));
  assert.deepEqual(gained.map((g) => [g.id, g.count]), [[rare, 1], [common, 1]], 'rarest first');

  const picked = [{ type: 'rewardPicked', choice: 0 }];
  assert.deepEqual(worldSounds({ type: 'eventPick' }, picked, { gear: 1 }).map((s) => s.name), ['gear']);
  assert.deepEqual(worldSounds({ type: 'eventPick' }, picked).map((s) => s.name), ['reward']);
  assert.ok(SOUND_NAMES.includes('gear'));
  // A rare piece or better that came with no pick is told as an opened one is; a pick has sounded its own.
  assert.deepEqual(worldSounds({ type: 'interact' }, [], { gear: 1, gearRarity: 'epic' }).map((s) => s.name), ['gear', 'lootEpic']);
  assert.deepEqual(worldSounds({ type: 'interact' }, [], { gear: 1, gearRarity: 'uncommon' }).map((s) => s.name), ['gear']);
  assert.deepEqual(worldSounds({ type: 'eventPick' }, picked, { gear: 1, gearRarity: 'legendary' }).map((s) => s.name), ['gear']);

  assert.equal(momentOf([], { gear: gained.filter((g) => g.id === common) }), null, 'a common piece has no title');
  const m = momentOf([], { gear: gained });
  assert.deepEqual([m.kind, m.title, m.tone], ['gear', itemDef(rare).name, 'gold']);
  assert.match(m.kicker, /^(Rare|Epic|Legendary) gear/);
  assert.equal(m.rarity, rarityOf(rare), 'the title wears the piece\'s rarity');
  assert.equal(momentOf([{ type: 'houndSlain' }], { gear: gained }).kind, 'hound', 'a weightier moment still wins');
  assert.ok(MOMENT_ORDER.includes('gear'));
});

test('under ground: a step echoes, each foot in turn, and coming out is heard', () => {
  const step = (steps) => worldSounds({ type: 'interiorMove' }, [], { steps });
  assert.deepEqual(step(0), [{ name: 'stepCave', at: 0, variant: 0 }]);
  assert.equal(step(1)[0].variant, 1);
  assert.ok(worldSounds({ type: 'interiorLeave' }, [{ type: 'interiorLeft' }]).some((s) => s.name === 'caveOut'));
  for (const name of ['stepCave', 'caveIn', 'caveOut']) assert.ok(SOUND_NAMES.includes(name), name);
});
