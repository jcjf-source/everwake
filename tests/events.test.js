import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EVENTS, EVENT_SITES, EVENT_TIERS, EFFECT_KINDS, REQUIREMENT_KINDS,
  validateEvent, validateEventSet, createEventSet, chainsOf,
} from '../src/data/events.js';
import { eventCandidates, drawEvent, missingFor, optionsOf, resolveOption, eventContextOf } from '../src/systems/events.js';
import { POI_TYPE_IDS } from '../src/data/pois.js';
import { asciiGame } from './helpers/asciiMap.js';

const leaveOption = () => ({ label: 'Leave', outcomes: [{ weight: 1, effects: [] }] });

/** A small set covering the shapes W01 must handle (the §6.1 example among them). */
function fixtureDefs() {
  return [
    {
      id: 'wiredCorpse', title: 'A wired corpse', sites: ['ruins', 'camp'], tiers: ['inner', 'mid'],
      hint: 'Something metal catches the light.',
      text: 'A man sits against the wall, long dead, a satchel in his lap.',
      options: [
        { label: 'Cut the wire', requires: { tool: 'lantern' }, outcomes: [{ weight: 1, text: 'The wire parts cleanly.', effects: [{ reward: 'satchel' }] }] },
        {
          label: 'Pull the satchel free', risk: 'Something may be waiting for that.',
          outcomes: [
            { weight: 2, text: 'It comes loose.', effects: [{ reward: 'satchel' }] },
            { weight: 1, text: 'A hiss, then fire.', effects: [{ damage: 5 }, { reward: 'satchel' }] },
          ],
        },
        { label: 'Read the note', outcomes: [{ weight: 1, text: 'Ashford cache.', effects: [{ lead: 'companyCache' }, { chain: 'wiredCorpseNote' }] }] },
        leaveOption(),
      ],
    },
    {
      id: 'wiredCorpseNote', title: 'The note', followUp: true, sites: ['ruins', 'camp'], tiers: ['inner', 'mid'],
      hint: 'A note.', text: 'The back of the note has a sketch.',
      options: [
        { label: 'Trade a stone for the sketch', requires: { items: { stone: 1 } }, outcomes: [{ weight: 1, effects: [{ items: { stone: -1 } }, { reveal: 4 }] }] },
        leaveOption(),
      ],
    },
    {
      id: 'lastCamp', title: 'The last camp', unique: true, sites: ['camp'], tiers: ['inner'],
      hint: 'A cold fire.', text: 'A bedroll, a cold fire, a journal.',
      options: [{ label: 'Read the journal', outcomes: [{ weight: 1, effects: [{ lore: 'wrenJournal' }] }] }],
    },
    {
      id: 'bell', title: 'The bell', weight: 3, sites: ['ruins'], tiers: ['mid'], minWake: 25, maxWake: 74,
      hint: 'A bell.', text: 'The tower still has its bell.',
      options: [
        { label: 'Ring it', outcomes: [{ weight: 1, effects: [{ wake: 15 }, { reveal: 10 }] }] },
        { label: 'Climb it', requires: { tool: 'rope', minHealth: 6 }, outcomes: [{ weight: 1, effects: [{ relic: 'hollowCoin' }] }] },
      ],
    },
    {
      id: 'ambushedTrail', title: 'Tracks', sites: ['travel'], tiers: ['inner', 'mid', 'deep'],
      hint: 'Tracks.', text: 'Fresh tracks cross the path.',
      options: [
        { label: 'Follow them', outcomes: [{ weight: 1, effects: [{ battle: { enemies: ['wolf', 'wolf'], modifiers: ['dark'] } }, { items: { food: 2 } }] }] },
        leaveOption(),
      ],
    },
  ];
}

const ctxOf = (over = {}) => ({ items: {}, health: 20, wake: 0, tools: [], relics: [], knowledge: [], ...over });

test('the game set is valid, and the fixture set is valid', () => {
  assert.deepEqual(validateEventSet([...EVENTS.list]), []);
  assert.deepEqual(validateEventSet(fixtureDefs()), []);
  assert.ok(Object.isFrozen(EVENTS) && Object.isFrozen(EVENTS.list));
});

test('event sites are the POI types plus travel and lead; kinds are listed', () => {
  assert.deepEqual([...EVENT_SITES], [...POI_TYPE_IDS, 'travel', 'lead']);
  assert.deepEqual([...EVENT_TIERS], ['inner', 'mid', 'deep']);
  assert.equal(EFFECT_KINDS.length, 20);
  assert.deepEqual([...REQUIREMENT_KINDS], ['tool', 'items', 'relic', 'knowledge', 'minHealth', 'minWake', 'noHeart', 'seals']);
});

test('malformed events are refused, each with a reason', () => {
  const base = () => fixtureDefs()[0];
  const cases = {
    'no open option': (d) => { d.options = [d.options[0]]; },
    'gamble without risk': (d) => { delete d.options[1].risk; },
    'takes items it does not require': (d) => { d.options[3] = { label: 'Pay', outcomes: [{ weight: 1, effects: [{ items: { wood: -2 } }] }] }; },
    'unknown item': (d) => { d.options[3].outcomes[0].effects = [{ items: { gold: 1 } }]; },
    'zero item count': (d) => { d.options[3].outcomes[0].effects = [{ items: { wood: 0 } }]; },
    'unknown enemy': (d) => { d.options[3].outcomes[0].effects = [{ battle: { enemies: ['dragon'] } }]; },
    'empty battle': (d) => { d.options[3].outcomes[0].effects = [{ battle: { enemies: [] } }]; },
    'gear card is not a charged card': (d) => { d.options[3].outcomes[0].effects = [{ card: 'slash' }]; },
    'two chains': (d) => { d.options[3].outcomes[0].effects = [{ chain: 'a' }, { chain: 'b' }]; },
    'two keys in one effect': (d) => { d.options[3].outcomes[0].effects = [{ heal: 2, damage: 1 }]; },
    'unknown effect': (d) => { d.options[3].outcomes[0].effects = [{ teleport: 1 }]; },
    'zero wake': (d) => { d.options[3].outcomes[0].effects = [{ wake: 0 }]; },
    'unknown requirement': (d) => { d.options[0].requires = { luck: 3 }; },
    'empty requires': (d) => { d.options[0].requires = {}; },
    'too many options': (d) => { d.options.push(leaveOption()); },
    'no options': (d) => { d.options = []; },
    'unknown site': (d) => { d.sites = ['castle']; },
    'unknown tier': (d) => { d.tiers = ['abyss']; },
    'maxWake below minWake': (d) => { d.minWake = 50; d.maxWake = 10; },
    'missing hint': (d) => { delete d.hint; },
    'zero weight outcome': (d) => { d.options[3].outcomes[0].weight = 0; },
    'bad id': (d) => { d.id = 'two words'; },
  };
  for (const [name, change] of Object.entries(cases)) {
    const d = base();
    change(d);
    assert.ok(validateEvent(d).length > 0, name);
  }
  assert.deepEqual(validateEvent(base()), []);
});

test('the set checks chains, follow-ups, loops and duplicates', () => {
  const defs = fixtureDefs();
  assert.deepEqual(chainsOf(defs[0]), ['wiredCorpseNote']);

  const unknown = fixtureDefs();
  unknown[0].options[2].outcomes[0].effects[1] = { chain: 'nowhere' };
  assert.ok(validateEventSet(unknown).some((p) => p.includes('unknown event nowhere')));

  const notFollowUp = fixtureDefs();
  notFollowUp[0].options[2].outcomes[0].effects[1] = { chain: 'bell' };
  assert.ok(validateEventSet(notFollowUp).some((p) => p.includes('not a follow-up')));

  const orphan = fixtureDefs();
  orphan[0].options[2].outcomes[0].effects.pop();
  assert.ok(validateEventSet(orphan).some((p) => p.includes('no event chains to')));

  const loop = fixtureDefs();
  loop[1].options[1].outcomes[0].effects = [{ chain: 'wiredCorpseNote' }];
  assert.ok(validateEventSet(loop).some((p) => p.startsWith('chain loop')));

  const dup = [...fixtureDefs(), fixtureDefs()[2]];
  assert.ok(validateEventSet(dup).some((p) => p.includes('duplicate id')));
});

test('createEventSet freezes a valid set and refuses an invalid one', () => {
  const set = createEventSet(fixtureDefs());
  assert.equal(set.list.length, 5);
  assert.equal(set.byId.bell.weight, 3);
  assert.ok(Object.isFrozen(set.byId.wiredCorpse.options[1].outcomes[1].effects[0]));
  const bad = fixtureDefs();
  bad[2].options = [];
  assert.throws(() => createEventSet(bad), /invalid event set/);
});

test('candidates follow site, tier and Wake, and skip follow-ups', () => {
  const set = createEventSet(fixtureDefs());
  const ids = (where) => eventCandidates(set, where).map((d) => d.id);
  assert.deepEqual(ids({ site: 'ruins', tier: 'inner' }), ['wiredCorpse']);
  assert.deepEqual(ids({ site: 'ruins', tier: 'mid', wake: 0 }), ['wiredCorpse']);
  assert.deepEqual(ids({ site: 'ruins', tier: 'mid', wake: 25 }), ['wiredCorpse', 'bell']);
  assert.deepEqual(ids({ site: 'ruins', tier: 'mid', wake: 75 }), ['wiredCorpse']);
  assert.deepEqual(ids({ site: 'travel', tier: 'deep' }), ['ambushedTrail']);
  assert.deepEqual(ids({ site: 'shrine', tier: 'inner' }), []);
});

test('candidates skip events met this expedition, then allow repeats but never a seen unique', () => {
  const set = createEventSet(fixtureDefs());
  const ids = (where) => eventCandidates(set, where).map((d) => d.id);
  assert.deepEqual(ids({ site: 'camp', tier: 'inner' }), ['wiredCorpse', 'lastCamp']);
  assert.deepEqual(ids({ site: 'camp', tier: 'inner', used: ['wiredCorpse'] }), ['lastCamp']);
  // Everything met this expedition: repeats come back, the unique one doesn't.
  assert.deepEqual(ids({ site: 'camp', tier: 'inner', used: ['wiredCorpse', 'lastCamp'] }), ['wiredCorpse']);
  assert.deepEqual(ids({ site: 'camp', tier: 'inner', seenUnique: ['lastCamp'] }), ['wiredCorpse']);
});

test('drawEvent is deterministic, weighted, and null when nothing fits', () => {
  const set = createEventSet(fixtureDefs());
  const where = { site: 'ruins', tier: 'mid', wake: 30 };
  // Weights: wiredCorpse 1, bell 3, so u32 % 4 = 0 is the corpse, 1–3 the bell.
  const counts = { wiredCorpse: 0, bell: 0 };
  for (let u = 0; u < 400; u++) counts[drawEvent(set, where, u)]++;
  assert.deepEqual(counts, { wiredCorpse: 100, bell: 300 });
  assert.equal(drawEvent(set, where, 0xdeadbeef), drawEvent(set, where, 0xdeadbeef));
  assert.equal(drawEvent(set, { site: 'shrine', tier: 'inner' }, 7), null);
});

test('missingFor and optionsOf say what an option still needs', () => {
  const set = createEventSet(fixtureDefs());
  const bell = set.byId.bell;
  assert.deepEqual(missingFor(bell.options[1], ctxOf({ health: 4 })), [
    { kind: 'tool', id: 'rope' },
    { kind: 'minHealth', need: 6, have: 4 },
  ]);
  assert.deepEqual(missingFor(bell.options[1], ctxOf({ tools: ['rope'], health: 6 })), []);

  const note = set.byId.wiredCorpseNote;
  assert.deepEqual(missingFor(note.options[0], ctxOf()), [{ kind: 'items', id: 'stone', need: 1, have: 0 }]);
  assert.deepEqual(missingFor(note.options[0], ctxOf({ items: { stone: 2 } })), []);

  const opts = optionsOf(set.byId.wiredCorpse, ctxOf());
  assert.deepEqual(opts.map((o) => [o.label, o.available]), [
    ['Cut the wire', false], ['Pull the satchel free', true], ['Read the note', true], ['Leave', true],
  ]);
  assert.equal(opts[1].risk, 'Something may be waiting for that.');
  assert.deepEqual(opts[0].missing, [{ kind: 'tool', id: 'lantern' }]);
});

test('resolveOption refuses an unknown or unmet option', () => {
  const set = createEventSet(fixtureDefs());
  const corpse = set.byId.wiredCorpse;
  assert.deepEqual(resolveOption(corpse, 9, ctxOf(), 0), { ok: false, reason: 'noOption' });
  assert.deepEqual(resolveOption(corpse, -1, ctxOf(), 0), { ok: false, reason: 'noOption' });
  assert.deepEqual(resolveOption(corpse, '1', ctxOf(), 0), { ok: false, reason: 'noOption' });
  assert.deepEqual(resolveOption(corpse, 0, ctxOf(), 0), { ok: false, reason: 'unmet', missing: [{ kind: 'tool', id: 'lantern' }] });
});

test('resolveOption picks a weighted outcome and returns a copy of its effects', () => {
  const set = createEventSet(fixtureDefs());
  const corpse = set.byId.wiredCorpse;
  // Weights 2 and 1: u32 % 3 of 0–1 is the safe outcome, 2 the trap.
  const safe = resolveOption(corpse, 1, ctxOf(), 0);
  const trap = resolveOption(corpse, 1, ctxOf(), 2);
  assert.deepEqual(safe, { ok: true, outcome: 0, text: 'It comes loose.', effects: [{ reward: 'satchel' }], chain: null });
  assert.deepEqual(trap, { ok: true, outcome: 1, text: 'A hiss, then fire.', effects: [{ damage: 5 }, { reward: 'satchel' }], chain: null });
  trap.effects[0].damage = 99;
  assert.equal(corpse.options[1].outcomes[1].effects[0].damage, 5);

  const note = resolveOption(corpse, 2, ctxOf(), 12345);
  assert.equal(note.chain, 'wiredCorpseNote');
  assert.deepEqual(note.effects, [{ lead: 'companyCache' }, { chain: 'wiredCorpseNote' }]);

  const left = resolveOption(corpse, 3, ctxOf(), 1);
  assert.deepEqual(left, { ok: true, outcome: 0, text: null, effects: [], chain: null });

  const trail = resolveOption(set.byId.ambushedTrail, 0, ctxOf(), 0);
  trail.effects[0].battle.enemies.push('boar');
  assert.deepEqual(set.byId.ambushedTrail.options[0].outcomes[0].effects[0].battle.enemies, ['wolf', 'wolf']);
});

test('eventContextOf reads a real game, with none of the later-task fields yet', () => {
  const { game } = asciiGame(['S . .']);
  const ctx = eventContextOf(game);
  assert.deepEqual(ctx.items, game.player.inventory.items);
  assert.notEqual(ctx.items, game.player.inventory.items);
  assert.equal(ctx.health, game.player.health);
  assert.equal(ctx.wake, 0);
  assert.deepEqual([ctx.tools, ctx.relics, ctx.knowledge], [[], [], []]);
});

test('later scenes wait for their expedition (data/events/later.js)', () => {
  const later = EVENTS.list.filter((d) => d.minExpedition !== undefined);
  assert.ok(later.length >= 6, 'a handful of them');
  for (const d of later) {
    const where = { site: d.sites[0], tier: d.tiers[0], wake: d.minWake ?? 0, country: d.countries?.[0] ?? null };
    const has = (expedition) => eventCandidates(EVENTS, { ...where, expedition }).some((c) => c.id === d.id);
    assert.equal(has(d.minExpedition - 1), false, `${d.id}: not before expedition ${d.minExpedition}`);
    assert.equal(has(d.minExpedition), true, `${d.id}: from expedition ${d.minExpedition}`);
    assert.equal(eventCandidates(EVENTS, where).some((c) => c.id === d.id), false, `${d.id}: an unnumbered draw is the first expedition's`);
  }
  assert.ok(validateEvent({ ...later[0], minExpedition: 1 }).some((p) => /minExpedition/.test(p)), 'from expedition 2 at the earliest');
});
