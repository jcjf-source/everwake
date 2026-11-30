/**
 * Drawn card art (ui/cardArt.js): every card has a scene, and every scene is
 * whole (no number that failed to work out).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BATTLE_CARD_IDS } from '../src/data/battleCards.js';
import { cardScene, DRAWN_CARD_IDS } from '../src/ui/cardArt.js';

test('every battle card has a drawn scene, and no scene is for a card that does not exist', () => {
  assert.deepEqual(BATTLE_CARD_IDS.filter((id) => !DRAWN_CARD_IDS.includes(id)), [], 'cards with no scene');
  assert.deepEqual(DRAWN_CARD_IDS.filter((id) => !BATTLE_CARD_IDS.includes(id)), [], 'scenes with no card');
  assert.equal(cardScene('noSuchCard'), null);
});

test('every scene is whole SVG: no NaN or undefined, and its tags balance', () => {
  for (const id of DRAWN_CARD_IDS) {
    const svg = cardScene(id);
    assert.ok(typeof svg === 'string' && svg.length > 50, id);
    assert.ok(!/NaN|undefined|Infinity/.test(svg), `${id}: a number failed`);
    const open = (svg.match(/<g[\s>]/g) ?? []).length;
    const close = (svg.match(/<\/g>/g) ?? []).length;
    assert.equal(open, close, `${id}: groups balance`);
    assert.ok(!/url\(#(?!ca-)/.test(svg), `${id}: only the shared gradients are used`);
  }
});
