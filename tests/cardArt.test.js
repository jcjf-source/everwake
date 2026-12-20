/**
 * Drawn card art (ui/cardArt.js): every card has a scene, and every scene is
 * whole (no number that failed to work out).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BATTLE_CARD_IDS } from '../src/data/battleCards.js';
import { cardImage, cardScene, DRAWN_CARD_IDS, WEAPON_ART_IMAGES } from '../src/ui/cardArt.js';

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

test('a card’s noise words are picked out, by how loud they are', async () => {
  const { aboutParts } = await import('../src/ui/cardFace.js');
  const { BATTLE_CARDS } = await import('../src/data/battleCards.js');
  assert.deepEqual(aboutParts('A spell: 4 damage. Loud.'), [{ text: 'A spell: 4 damage. ' }, { text: 'Loud.', loud: 1 }]);
  assert.deepEqual(aboutParts('A spell: 10 damage. Very loud.').at(-1), { text: 'Very loud.', loud: 2 });
  assert.deepEqual(aboutParts('Lose 3 health. Deafening. Exhaust.').map((p) => p.loud ?? 0), [0, 3, 0]);
  assert.deepEqual(aboutParts('5 block.'), [{ text: '5 block.' }]);
  // Every loud card says so, in the words its noise calls for.
  for (const [id, c] of Object.entries(BATTLE_CARDS)) {
    if (!c.loud) continue;
    const said = aboutParts(c.about).filter((p) => p.loud).map((p) => p.loud);
    assert.deepEqual(said, [c.loud], id);
  }
});

test('weapons with dedicated card art resolve to existing files', () => {
  assert.ok(WEAPON_ART_IMAGES.emberblade, 'Emberblade has its own wide-screen weapon card art');
  for (const id of Object.keys(WEAPON_ART_IMAGES)) {
    const url = cardImage(id);
    assert.ok(url, `${id}: cardImage resolves`);
    assert.ok(existsSync(fileURLToPath(url)), `${id}: asset file exists`);
  }
});
