import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  idName, describeNeed, describeNeeds, optionButtons, sceneView, describeRefused, describeEffect, outcomeView, QUIET_OUTCOME,
} from '../src/ui/eventText.js';
import { optionsOf, resolveOption } from '../src/systems/events.js';
import { DEBUG_EVENTS } from '../src/data/debugEvents.js';

const ctx = (over = {}) => ({ items: {}, health: 20, wake: 0, tools: [], relics: [], knowledge: [], ...over });
const corpse = DEBUG_EVENTS.byId.debugWiredCorpse;
const note = DEBUG_EVENTS.byId.debugWiredCorpseNote;

test('every option is a button; unmet ones are greyed with what they need', () => {
  const buttons = optionButtons(optionsOf(corpse, ctx()));
  assert.equal(buttons.length, 4);
  assert.deepEqual(buttons.map((b) => b.key), [1, 2, 3, 4]);
  assert.deepEqual(buttons.map((b) => b.enabled), [false, true, true, true]);
  assert.equal(buttons[0].need, 'Needs 1 hunting knife (you have 0)');
  assert.equal(buttons[0].label, '1. Cut the wire. Needs 1 hunting knife (you have 0)');
  assert.equal(buttons[1].risk, 'Something may be waiting for that.');
  assert.equal(buttons[1].need, null);
  assert.equal(buttons[1].label, '2. Pull the satchel free. Something may be waiting for that.');
  assert.equal(buttons[3].label, '4. Leave him be');
  // With the knife carried the option opens.
  assert.equal(optionButtons(optionsOf(corpse, ctx({ items: { huntingKnife: 1 } })))[0].enabled, true);
});

test('a need for health greys an option until the player has it', () => {
  const low = optionButtons(optionsOf(note, ctx({ health: 8 })));
  assert.equal(low[1].enabled, false);
  assert.equal(low[1].need, 'Needs 12 health (you have 8)');
  assert.equal(low[0].need, 'Needs Rope');
  assert.equal(optionButtons(optionsOf(note, ctx({ health: 12 })))[1].enabled, true);
});

test('a refused option says what it needs', () => {
  const r = resolveOption(corpse, 0, ctx(), 0);
  assert.equal(r.ok, false);
  assert.equal(describeRefused(r), 'Needs 1 hunting knife (you have 0).');
  assert.equal(describeRefused({ ok: false, reason: 'noOption' }), 'That isn’t something you can do here.');
});

test('effects read as what they do', () => {
  assert.equal(describeEffect({ items: { rations: 2, wood: 1 } }), 'Found: 1 wood, 2 rations');
  assert.equal(describeEffect({ items: { stone: -1 } }), 'Lost: 1 stone');
  assert.equal(describeEffect({ items: { herbs: 2, stone: -1 } }), 'Found: 2 herbs · Lost: 1 stone');
  assert.equal(describeEffect({ heal: 6 }), '+6 health');
  assert.equal(describeEffect({ damage: 5 }), '−5 health');
  assert.equal(describeEffect({ wake: 15 }), '+15 Wake');
  assert.equal(describeEffect({ wake: -15 }), '−15 Wake');
  assert.equal(describeEffect({ battle: { enemies: ['wolf', 'wolf'] } }), 'A fight: Wolf, Wolf');
  assert.equal(describeEffect({ card: 'herbalSurge' }), 'Card: Herbal Surge');
  assert.equal(describeEffect({ relic: 'glassMoth' }), 'Relic: Glass Moth');
  assert.equal(describeEffect({ study: 'mirefog' }), 'You learn how the mirefog works');
  assert.equal(describeEffect({ spawn: 'boar' }), 'Something stirs nearby: boar');
  assert.equal(describeEffect({ reward: 'satchel' }), 'A find to choose from');
  assert.equal(describeEffect({ chain: 'debugWiredCorpseNote' }), null);
});

test('the sample set is only for the debug preview', async () => {
  const { EVENTS } = await import('../src/data/events.js');
  for (const d of DEBUG_EVENTS.list) assert.equal(EVENTS.byId[d.id], undefined);
});
