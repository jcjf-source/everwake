/**
 * Where things are, in words, and the Map dialog's landmark marks (ui/bearings.js, render/mapMarks.js).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bearingOf, whereFrom, wayTo, mapSummary, landmarkMarks, COMPASS } from '../src/ui/bearings.js';
import { layoutLabels, markText } from '../src/render/mapMarks.js';
import { hexNeighbors } from '../src/world/hex.js';

const hex = (q, r) => ({ q, r });
const O = hex(0, 0);

test('a bearing is the compass point on screen: north is up, a row down is south', () => {
  assert.equal(bearingOf(O, O), null);
  assert.equal(bearingOf(O, hex(5, 0)), 'east');
  assert.equal(bearingOf(O, hex(-5, 0)), 'west');
  assert.equal(bearingOf(O, hex(-3, 6)), 'south', 'straight down the screen');
  assert.equal(bearingOf(O, hex(3, -6)), 'north');
  assert.equal(bearingOf(O, hex(4, -4)), 'north-east');
  assert.equal(bearingOf(O, hex(0, 4)), 'south-east');
  assert.equal(bearingOf(O, hex(-4, 4)), 'south-west');
  assert.equal(bearingOf(O, hex(0, -4)), 'north-west');
  // There and back are opposite, and every neighbour has a bearing.
  for (const n of hexNeighbors(hex(3, -2))) {
    const there = COMPASS.indexOf(bearingOf(hex(3, -2), n));
    assert.ok(there >= 0);
    assert.equal(COMPASS.indexOf(bearingOf(n, hex(3, -2))), (there + 4) % 8);
  }
});

test('where a hex is from a place, and the way to one', () => {
  assert.equal(whereFrom(hex(5, 0), O, 'the sanctuary'), '5 hexes east of the sanctuary');
  assert.equal(whereFrom(hex(0, -1), O, 'the sanctuary'), '1 hex north-west of the sanctuary');
  assert.equal(whereFrom(O, O, 'the sanctuary'), 'at the sanctuary');
  assert.equal(wayTo(O, hex(4, -4)), '4 hexes to the north-east');
  assert.equal(wayTo(O, O), 'here');
});

test('the Map summary says how much is mapped, where you are and the way to the pass, with no coordinates', () => {
  const s = mapSummary({ known: 644, total: 21931, position: hex(10, -10), sanctuary: O, tier: 'Inner Wilds', pass: hex(60, -60) });
  assert.equal(s, '2% of the land mapped · You are 10 hexes north-east of the sanctuary, in the Inner Wilds · The pass is 50 hexes to the north-east');
  assert.doesNotMatch(s, /q \d|r \d/);
  assert.match(mapSummary({ known: 61, total: 21931, position: O, sanctuary: O, tier: 'Inner Wilds' }), /^Under 1% of the land mapped · You are at the sanctuary$/);
  assert.match(mapSummary({ known: 0, total: 10, position: O, sanctuary: O }), /^0% /);
  assert.match(mapSummary({ known: 5, total: 10, position: O, sanctuary: O, pass: hex(2, 0), passOpen: true }), /The pass stands open 2 hexes to the east$/);
});

test('a landmark in the picture is marked on its hex; one beyond it at the edge, on the line towards it', () => {
  const toScreen = (h) => ({ x: 200 + h.q * 10, y: 150 + h.r * 10 });
  const marks = landmarkMarks([
    { at: hex(2, 3), label: 'Sanctuary', kind: 'sanctuary' },
    { at: hex(100, 0), label: 'The pass', kind: 'pass' },
    { at: hex(0, -100), label: 'Old waystone', kind: 'waystone' },
    { at: hex(-300, 300), label: 'Far stone' },
  ], toScreen, 400, 300, { inset: 20, from: hex(1, 0) });
  assert.deepEqual({ x: marks[0].x, y: marks[0].y, inside: marks[0].inside }, { x: 220, y: 180, inside: true });
  assert.equal(marks[0].distance, 4);
  // East: on the right edge at mid height, pointing east.
  assert.equal(marks[1].inside, false);
  assert.ok(Math.abs(marks[1].x - 380) < 1e-9 && Math.abs(marks[1].y - 150) < 1e-9);
  assert.equal(marks[1].angle, 0);
  assert.equal(marks[1].distance, 99);
  // North: on the top edge.
  assert.ok(Math.abs(marks[2].y - 20) < 1e-9 && Math.abs(marks[2].x - 200) < 1e-9);
  // A corner: never outside the inset box.
  assert.ok(marks[3].x >= 20 - 1e-9 && marks[3].y <= 280 + 1e-9);
  assert.equal(marks[3].kind, 'place');
  assert.equal(landmarkMarks([{ at: O, label: 'x' }], toScreen, 400, 300)[0].distance, null);
});

test('labels: a name in the picture, name and distance beyond it; clear of the edge and of each other', () => {
  assert.equal(markText({ inside: true, label: 'Sanctuary', distance: 4 }), 'Sanctuary');
  assert.equal(markText({ inside: false, label: 'The pass', distance: 99 }), 'The pass · 99');
  assert.equal(markText({ inside: false, label: 'The pass', distance: null }), 'The pass');
  const marks = [
    { x: 380, y: 150, inside: false, angle: 0 },          // right edge
    { x: 380, y: 152, inside: false, angle: 0.01 },       // almost on top of it
    { x: 200, y: 20, inside: false, angle: -Math.PI / 2 }, // top edge
    { x: 390, y: 100, inside: true, angle: 0 },           // in the picture, hard by the right edge
    { x: 50, y: 100, inside: true, angle: 0 },
  ];
  const widths = [80, 80, 60, 70, 70];
  const at = layoutLabels(marks, widths, 400, 300);
  at.forEach((p, i) => {
    assert.ok(p.x - widths[i] / 2 >= 4 - 1e-9 && p.x + widths[i] / 2 <= 396 + 1e-9, `label ${i} is inside across`);
    assert.ok(p.y >= 12 - 1e-9 && p.y <= 288 + 1e-9, `label ${i} is inside down`);
  });
  assert.ok(at[0].x < 380 - 40, 'an edge label sits inward of its arrow');
  assert.ok(Math.abs(at[1].y - at[0].y) >= 16, 'the second steps off the first');
  assert.ok(at[2].y > 20, 'under an arrow on the top edge');
  assert.ok(at[3].x < 390, 'to the left when there is no room on the right');
  assert.ok(at[4].x > 50, 'to the right otherwise');
});
