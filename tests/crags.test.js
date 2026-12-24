/** Which of the Reach's shores are rock (render/crags.js), and what lies along them (render/rockyShore.js). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cragsOf } from '../src/render/crags.js';
import { bouldersAt, sprayGeometry } from '../src/render/rockyShore.js';
import { startAtHarbour } from '../tools/previewReach.js';
import { createWorld } from '../src/world/world.js';
import { hexDistance, hexNeighbors } from '../src/world/hex.js';
import { hashCoords } from '../src/core/hash.js';
import { createRng } from '../src/core/rng.js';

const { world } = startAtHarbour('everwake');
const crags = cragsOf(world);
const shore = world.cells.filter((h) => world.tileAt(h)?.terrain === 'sand' && hexNeighbors(h).some((n) => world.tileAt(n)?.sea));

test('every island has both rock and beach, in stretches', () => {
  const isles = new Map();
  let alike = 0, pairs = 0;
  for (const h of shore) {
    const { island } = world.tileAt(h);
    if (!isles.has(island)) isles.set(island, [0, 0]);
    isles.get(island)[Number(crags(h))]++;
    for (const n of hexNeighbors(h)) if (shore.some((o) => o.q === n.q && o.r === n.r)) { pairs++; alike += crags(h) === crags(n); }
  }
  for (const [id, [sand, rock]] of isles) assert.ok(sand && rock, `${id}: ${sand} of sand, ${rock} of rock`);
  assert.ok(alike / pairs > 0.7, `${alike} of ${pairs} neighbours alike`);
});

test('a boat comes in to a beach, and only a shore is ever rock', () => {
  for (const p of world.islands) assert.equal(crags(p.landing.land), false, p.id);
  for (const h of world.cells) {
    if (!crags(h)) continue;
    assert.equal(world.tileAt(h).terrain, 'sand');
    assert.ok(world.islands.every((p) => hexDistance(p.landing.water, h) > 2));
    assert.ok(hexNeighbors(h).some((n) => world.tileAt(n)?.sea));
  }
});

test('the same seed gives the same coast, and another a different one', () => {
  const again = cragsOf(startAtHarbour('everwake').world);
  assert.ok(shore.every((h) => again(h) === crags(h)));
  const other = cragsOf(startAtHarbour('another').world);
  assert.ok(shore.some((h) => other(h) !== crags(h)));
});

test('the land above the stair has none', () => {
  assert.equal(cragsOf(createWorld('everwake', 30)), null);
});

test('boulders stand at the water, low in the middle where a captain wades across', () => {
  for (let i = 0; i < 200; i++) {
    for (const b of bouldersAt((salt) => hashCoords(i, 3, salt))) {
      assert.ok(b.out > 0 && b.out < 0.5 && Math.abs(b.along) <= 0.5);
      if (Math.abs(b.along) < 0.2 && b.out < 0.3) assert.ok(b.tall < 0.12, `${b.tall}`);
    }
  }
});

test('the spray is one small mesh, and stays by its own side of the hex', () => {
  const geo = sprayGeometry(createRng(2607).next);
  assert.ok(geo.index.count / 3 <= 120);
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox;
  assert.ok(min.y >= 0 && max.y < 1.3 && min.x > -0.3 && max.x < 0.5 && max.z <= 0.5);
});
