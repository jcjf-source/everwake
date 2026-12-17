/**
 * The hand of cards in the battle scene, as numbers (src/ui/handLayout.js),
 * and what the scene shows round the fight (src/ui/battleText.js).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { createBattle, MAX_HAND, NO_RULES } from '../src/systems/battle.js';
import { battleCardDef } from '../src/data/battleCards.js';
import { battleHandButtons, battleTable, cardArt } from '../src/ui/battleText.js';
import { CARD_RATIO, LOOK_MS, cardWidth, handSlots, isTight, keptCount, peekScale, phoneFan, pressKind, slotAt, spring } from '../src/ui/handLayout.js';

test('the fan: centred, overlapping when there is no room, turned and lowered towards its ends', () => {
  const at = { centreX: 400, baseY: 500, cardWidth: 100, room: 800 };
  assert.deepEqual(handSlots(0, at), []);
  assert.deepEqual(handSlots(1, at), [{ x: 400, y: 500, r: 0 }]);
  const five = handSlots(5, at);
  assert.deepEqual(five.map((s) => s.x), [240, 320, 400, 480, 560]); // 80% of a card apart when there is room
  assert.deepEqual(five.map((s) => s.r), [-12, -6, 0, 6, 12]);
  assert.ok(five[0].y > five[1].y && five[1].y > five[2].y && five[0].y === five[4].y);
  // Ten cards in a narrow hand still fit its room, and the fan never opens past 30 degrees.
  const ten = handSlots(10, { ...at, room: 360 });
  assert.ok(ten[0].x - 50 >= 400 - 180 - 1e-9 && ten[9].x + 50 <= 400 + 180 + 1e-9);
  assert.equal(ten[9].r - ten[0].r, 30);
});

test('the card at a point is the topmost one resting there', () => {
  const slots = handSlots(5, { centreX: 400, baseY: 500, cardWidth: 100, room: 800 });
  assert.equal(slotAt(slots, 100, 200), 0);
  assert.equal(slotAt(slots, 100, 300), 1); // cards 0 and 1 are both here: the later one lies on top
  assert.equal(slotAt(slots, 100, 609), 4);
  assert.equal(slotAt(slots, 100, 150), -1);
  assert.equal(slotAt(slots, 100, 620), -1);
});

test('a phone keeps a full fan when there is room and tucks the feet as the controls grow', () => {
  const tall = phoneFan(390, 844, 179);
  assert.equal(tall.width, cardWidth(390, 844));
  assert.equal(tall.tucked, false);
  assert.ok(tall.visible >= tall.width * CARD_RATIO);
  const bare = phoneFan(405, 508, 109);
  const pouch = phoneFan(405, 508, 156);
  assert.equal(bare.width, pouch.width);
  assert.equal(bare.tucked, false);
  assert.equal(pouch.tucked, true);
  assert.ok(pouch.visible < bare.visible && pouch.visible + 156 <= 508 * 0.6);
  const short = phoneFan(320, 402, 156);
  assert.ok(short.width >= 96 && short.visible >= 88, 'room for a cost, a name and two effects');
});

test('the exposed upper left of every turned card takes a touch and empty corners do not', () => {
  for (const [w, h] of [[320, 402], [405, 508], [390, 844], [540, 678]]) {
    const { width: cw, visible, inset } = phoneFan(w, h, 156);
    const at = { centreX: w / 2, baseY: h - visible + cw * CARD_RATIO / 2, cardWidth: cw, room: w - 2 * inset };
    for (let n = 1; n <= MAX_HAND; n++) {
      const slots = handSlots(n, at);
      // Press inside the upper left corner of the artwork, where even a large hand can be picked up.
      const dx = cw * (0.16 - 0.5);
      const dy = cw * (0.16 - CARD_RATIO / 2);
      slots.forEach((slot, i) => {
        const angle = slot.r * Math.PI / 180;
        const x = slot.x + dx * Math.cos(angle) - dy * Math.sin(angle);
        const y = slot.y + dx * Math.sin(angle) + dy * Math.cos(angle);
        assert.ok(x > 0 && x < w && y > h - visible && y < h);
        assert.equal(slotAt(slots, cw, x, y), i, `${w}×${h}, card ${i + 1} of ${n}`);
      });
      assert.equal(slotAt(slots, cw, w / 2, h - visible - 10), -1);
    }
  }
  const four = handSlots(4, { centreX: 200, baseY: 180, cardWidth: 120, room: 350 });
  assert.equal(slotAt(four, 120, 18, 120), 0, 'the tilted left edge reaches outside the unturned column');
  assert.equal(slotAt(four, 120, 26, 244), -1, 'a point below that edge hits the ground');
});

test('card size and springs', () => {
  assert.equal(cardWidth(390, 844), 121);   // a phone: five overlap across it
  assert.equal(cardWidth(1280, 800), 224);  // a desktop: large
  assert.equal(cardWidth(3000, 2000), 236); // never huge
  assert.equal(cardWidth(844, 390), 109);
  assert.ok(peekScale(100) === 1.6 && peekScale(121) > 1.36 && peekScale(200) === 1.15 && peekScale(60) === 1.6);
  // A spring comes to rest on its target.
  let p = 0; let v = 0;
  for (let i = 0; i < 240; i++) [p, v] = spring(p, v, 100, 230, 24, 1 / 60);
  assert.ok(Math.abs(p - 100) < 0.01 && Math.abs(v) < 0.01);
});

test('which cards stay on the table when the hand changes', () => {
  // A card was played (it has already left): the rest stay, and anything after them is new.
  assert.equal(keptCount(['a', 'b'], [true, true], ['a', 'b', 'c']), 2);
  // A new turn: only what is retained stays.
  assert.equal(keptCount(['a', 'b', 'c'], [false, true, false], ['b', 'x', 'y']), 1);
  assert.equal(keptCount(['a', 'b'], [false, false], ['a', 'b']), 0);
  // Not what was expected: deal afresh.
  assert.equal(keptCount(['a', 'b'], [true, true], ['b', 'a']), 0);
  assert.equal(keptCount(['a', 'b'], [true, true], ['a']), 0);
});

test('what the scene shows round the fight, and each card\'s face', () => {
  const b = createBattle({
    seedNumber: 7, origin: hex(3, 3), enemies: [{ id: 1, type: 'wolf', home: hex(5, 3) }], rules: { ...NO_RULES, halfHeal: [] },
    player: { health: 20, maxHealth: 24, attack: 4, defense: 1, cards: { slash: 4, brace: 3, riposte: 1 }, pack: {} },
  });
  const t = battleTable(b);
  assert.deepEqual([t.turn, t.energy, t.maxEnergy, t.health, t.maxHealth, t.tags], ['Turn 1', 3, 3, 20, 24, []]);
  assert.equal(t.draw + t.discard + b.hand().length, 8);
  for (const c of battleHandButtons(b, null)) {
    assert.equal(c.title, battleCardDef(c.card).name);
    assert.equal(c.art, { slash: 'attack', brace: 'block', riposte: 'block' }[c.card]);
    assert.equal(c.retain, c.card === 'riposte');
    assert.equal(c.why, '');
  }
  assert.deepEqual(['slash', 'herbalSurge', 'brace', 'dodge', 'feint', 'smokeBomb'].map((id) => cardArt(battleCardDef(id))), ['attack', 'heal', 'block', 'dodge', 'trick', 'trick']);
});

test('a Follow-up card lights up once you have struck this turn', () => {
  const b = createBattle({
    seedNumber: 7, origin: hex(3, 3), enemies: [{ id: 1, type: 'boar', home: hex(5, 3) }], rules: { ...NO_RULES, halfHeal: [] },
    player: { health: 24, maxHealth: 24, attack: 4, defense: 1, cards: { pressOn: 5 }, pack: {} },
  });
  assert.ok(battleHandButtons(b, null).every((c) => !c.ready), 'nothing struck yet');
  assert.ok(b.act({ type: 'card', index: 0, target: 1 }).ok);
  const hand = battleHandButtons(b, null);
  assert.ok(hand.length > 0 && hand.every((c) => c.ready && c.label.includes('follow-up ready')));
});

test('a quick tap plays a card; a finger held on it only reads it; a mouse always taps', () => {
  assert.equal(pressKind(120, 'touch'), 'tap');
  assert.equal(pressKind(LOOK_MS - 1, 'pen'), 'tap');
  assert.equal(pressKind(LOOK_MS, 'touch'), 'look');
  assert.equal(pressKind(2000, 'touch'), 'look');
  assert.equal(pressKind(2000, 'mouse'), 'tap');
});

test('a hand is tight when each card shows less than seven tenths of itself', () => {
  const cw = 120;
  const wide = handSlots(4, { centreX: 400, baseY: 500, cardWidth: cw, room: 800 });
  const close = handSlots(4, { centreX: 200, baseY: 500, cardWidth: cw, room: 330 });
  assert.equal(isTight(wide, cw), false);
  assert.equal(isTight(close, cw), true);
  assert.equal(isTight(handSlots(1, { centreX: 200, baseY: 500, cardWidth: cw, room: 100 }), cw), false);
});
