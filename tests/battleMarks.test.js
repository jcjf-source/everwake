/**
 * Where things stand in the battle's picture (src/render/battleArt.js): the
 * ground under a fight, and the marks and names over the heads kept clear of
 * each other and of what hangs over the picture.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hexDistance } from '../src/world/hex.js';
import { lineupHex, lineupTiles, lineupTiltGround, lineupTiltView, markSpot, raisesOf, screensFighter, spreadMarks, topRoomAt, LINEUP_PLAYER } from '../src/render/battleArt.js';

test('however many stand in the line and however large the screen, the ground runs on past the line', () => {
  for (const [w, h] of [[1280, 800], [390, 844], [844, 390], [1920, 1080]]) for (let n = 1; n <= 6; n++) {
    const line = lineupTiles(n);
    const tiles = lineupTiltGround(lineupTiltView(line, w, h, 88, 'grassland', h * 0.4, 40, n), line);
    assert.notEqual(tiles, line, `${w}x${h}, ${n}: the strip alone would be a slab hung over the land`);
    assert.ok(tiles.length <= 1000, `${w}x${h}, ${n}: ${tiles.length} hexes`);
  }
});

test('six places, each its own, and nothing tall between any of them and the camera', () => {
  const at = [LINEUP_PLAYER, ...[0, 1, 2, 3, 4, 5].map(lineupHex)];
  for (let i = 0; i < at.length; i++) for (let k = i + 1; k < at.length; k++) assert.ok(hexDistance(at[i], at[k]) > 0.5, `${i} and ${k}`);
  assert.ok(screensFighter({ q: -1, r: 2 }) && !screensFighter({ q: 2, r: -3 }) && !screensFighter({ q: -8, r: 1 }));
});

test('a mark keeps under what hangs over the picture, or goes beside the head where there is no height for it', () => {
  const tops = [{ left: 0, right: 100, bottom: 40 }, { left: 300, right: 380, bottom: 60 }];
  assert.deepEqual([topRoomAt(tops, 50, 10), topRoomAt(tops, 200, 10), topRoomAt(tops, 320, 30)], [40, 0, 60]);
  const high = markSpot(200, 300, 20, 40, 15);
  assert.ok(high.x === 200 && high.y < 300 - 20);
  const beside = markSpot(200, 70, 20, 40, 15);
  assert.ok(beside.x < 200 - 15 && beside.y - 20 >= 40);
});

test('marks at one height are moved apart, and one standing behind another has its mark raised over it', () => {
  const marks = [{ x: 100, y: 50, r: 20 }, { x: 110, y: 50, r: 20 }];
  spreadMarks(marks);
  assert.ok(marks[1].x - marks[0].x >= 48);
  const { ups, clear } = raisesOf([{ x: 100, crown: 300, half: 25, nameHalf: 30 }, { x: 110, crown: 290, half: 25, nameHalf: 30 }], 18);
  assert.ok(clear && ups[0] === 0 && ups[1] > 0);
});
