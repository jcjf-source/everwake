import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ruinInterior } from '../src/world/interiorGen.js';
import { hexKey } from '../src/world/hex.js';
import { ROOM_KINDS, ruinPlan } from '../src/render/interiorRuins.js';
import { TERRAIN_COLORS } from '../src/render/terrainStyle.js';
import { FLOOR_LAYS, FLOOR_LOOKS, FLOOR_ROOMS, PLAIN_FLOOR, colourGap, floorAt, floorColour, floorOfTell, floorsKey, labOf, ruinFloors } from '../src/render/ruinFloors.js';

const TELLS = Object.keys(ROOM_KINDS);
const RUINS = [];
for (const great of [false, true]) for (const rooms of [2, 3, 4]) for (const ring of [[], [1, 4], [0, 1, 2, 3, 4, 5]]) {
  const site = { q: 3 * rooms - ring.length, r: ring.length * 5 - 7 };
  RUINS.push({ site, layout: ruinInterior(99 + rooms, site, rooms, { ring, great }) });
}
const told = (layout, shift = 0) => layout.chambers.map((c) => ({ index: c.index, tell: TELLS[(c.index + shift) % TELLS.length], opened: false, heart: c.heart }));

test('every kind of room has a floor of its own: a colour, a second colour and a way of laying no other kind has', () => {
  const lays = new Set();
  for (const kind of [...FLOOR_ROOMS, PLAIN_FLOOR]) {
    const of = FLOOR_LOOKS[kind];
    assert.ok(of, `${kind} has no floor`);
    for (const c of [of.stone, of.accent]) { assert.equal(c.length, 3); for (const v of c) assert.ok(v >= 0 && v <= 255); }
    assert.ok(of.share > 0 && of.share <= 0.5, `${kind}: its second colour takes ${of.share}`);
    assert.ok(Object.values(FLOOR_LAYS).includes(of.lay));
    assert.ok(Number.isFinite(of.turn));
    lays.add(of.lay);
  }
  assert.equal(lays.size, FLOOR_ROOMS.length + 1, 'two kinds are laid alike');
  // Every kind of chamber there is (interiorRuins.js ROOM_KINDS) is one of them.
  for (const tell of TELLS) assert.ok(FLOOR_ROOMS.includes(floorOfTell(tell)), `${tell} has no floor`);
  // The plain floor is the one ruin floor always was: a fight's hall is paved with it (glTerrain.js).
  assert.deepEqual([...FLOOR_LOOKS.plain.stone], [...TERRAIN_COLORS.ruinFloor]);
});

test('the kinds are told apart at a glance: any two lie 15 or more apart in CIE L*a*b* (delta E 76), as stone alone and with their second colour', () => {
  const MARGIN = 15; // (about 2 is the least the eye sees side by side; a 5% tint of the old floor is under 3)
  let least = Infinity;
  for (const a of FLOOR_ROOMS) for (const b of FLOOR_ROOMS) {
    if (a >= b) continue;
    const whole = colourGap(floorColour(a), floorColour(b));
    const stone = colourGap(FLOOR_LOOKS[a].stone, FLOOR_LOOKS[b].stone);
    assert.ok(whole >= MARGIN, `${a} and ${b} are ${whole.toFixed(1)} apart as a whole`);
    assert.ok(stone >= MARGIN, `${a} and ${b} are ${stone.toFixed(1)} apart in their stone`);
    least = Math.min(least, whole, stone);
  }
  assert.ok(least >= MARGIN);
  // Not by hue alone, which a lantern's warm light takes most of: the lightest and darkest are far apart in value,
  // and no three kinds share one value.
  const light = FLOOR_ROOMS.map((k) => labOf(floorColour(k))[0]).sort((a, b) => a - b);
  assert.ok(light[light.length - 1] - light[0] >= 25, `values run only from ${light[0].toFixed(0)} to ${light[light.length - 1].toFixed(0)}`);
  // And each is plainly not the floor all of them once were, but for nothing: the plain floor is still a floor.
  for (const k of FLOOR_ROOMS) assert.ok(colourGap(floorColour(k), floorColour(PLAIN_FLOOR)) >= 10, `${k} is the old floor again`);
  // The measure itself: white, black, and a 5% tint.
  assert.ok(Math.abs(labOf([255, 255, 255])[0] - 100) < 0.01);
  assert.ok(Math.abs(labOf([0, 0, 0])[0]) < 0.01);
  assert.ok(colourGap([132, 125, 111], [132 * 1.05, 125, 111]) < 3);
});

test('a hex and a part of the paving are of their room\'s kind, by the plan and the chambers', () => {
  for (const { layout } of RUINS) {
    const plan = ruinPlan(layout);
    for (const shift of [0, 2]) {
      const chambers = told(layout, shift);
      const floors = ruinFloors(plan, chambers);
      const seen = new Set();
      for (const r of plan.rooms) {
        const want = r.kind === 'court' ? 'court' : r.kind === 'passage' ? 'passage' : ROOM_KINDS[chambers.find((c) => c.index === r.index).tell].name;
        assert.equal(floors.ofRoom(r.id), want);
        for (const h of r.hexes) { assert.equal(floors.ofHex(h), want, `${hexKey(h)} of ${r.id}`); seen.add(hexKey(h)); }
      }
      // All the floor there is lies in some room, and so has a kind.
      for (const h of plan.floor) assert.ok(seen.has(hexKey(h)) && FLOOR_ROOMS.includes(floors.ofHex(h)), `${hexKey(h)} has no floor`);
      for (const p of plan.paving) assert.equal(floors.ofPart(p), floors.ofRoom(p.room));
      assert.equal(floors.ofHex(layout.court), 'court');
      assert.equal(floors.ofHex(layout.mouth), plan.rooms.find((r) => r.hexes.some((h) => hexKey(h) === hexKey(layout.mouth))).kind === 'court' ? 'court' : 'passage');
    }
  }
});

test('a chamber not told, or not among the chambers, has the plain floor; the court and the passages keep theirs', () => {
  const { layout } = RUINS[RUINS.length - 1];
  const plan = ruinPlan(layout);
  const chambers = told(layout).map((c) => (c.index === 0 ? { ...c, tell: null } : c.index === 1 ? { ...c, tell: 'crystal' } : c)).filter((c) => c.index !== 2);
  const floors = ruinFloors(plan, chambers);
  for (const r of plan.rooms) {
    if (r.kind !== 'chamber') { assert.equal(floors.ofRoom(r.id), r.kind); continue; }
    const plain = r.index <= 2;
    for (const h of r.hexes) assert.equal(floors.ofHex(h) === PLAIN_FLOOR, plain, `chamber ${r.index}`);
  }
  for (const r of plan.rooms) assert.equal(ruinFloors(plan).ofRoom(r.id), r.kind === 'chamber' ? PLAIN_FLOOR : r.kind);
  assert.equal(floors.ofHex({ q: 99, r: 99 }), PLAIN_FLOOR);
  assert.equal(floorOfTell(undefined), PLAIN_FLOOR);
  assert.deepEqual(floorAt('nothing', { q: 0, r: 0 }), floorAt(PLAIN_FLOOR, { q: 0, r: 0 }));
});

test('the same plan and chambers give the same floors, and the floors are laid again only when a room becomes another kind', () => {
  const { layout, site } = RUINS[4];
  const plan = ruinPlan(layout);
  const a = told(layout);
  assert.equal(ruinFloors(plan, a), ruinFloors(plan, a.map((c) => ({ ...c, opened: true })).reverse()), 'opening a room, or their order, laid them again');
  assert.equal(floorsKey(a), floorsKey(a.map((c) => ({ ...c, opened: true })).reverse()));
  assert.notEqual(floorsKey(a), floorsKey(told(layout, 1)));
  const kinds = (ch) => plan.floor.map((h) => ruinFloors(plan, ch).ofHex(h)).join();
  const first = kinds(a);
  assert.notEqual(kinds(told(layout, 1)), first);
  assert.equal(kinds(a), first);
  // A hex's own floor: the same each time, by the hex and the site, near its kind's, and not every hex alike.
  for (const kind of FLOOR_ROOMS) {
    const stains = new Set();
    for (const h of plan.floor) {
      const own = floorAt(kind, h, site);
      assert.deepEqual(own, floorAt(kind, { ...h }, { ...site }));
      assert.ok(own.stain >= 0 && own.stain <= 1);
      for (const c of [own.stone, own.accent]) for (const v of c) assert.ok(v >= 0 && v <= 255);
      const off = colourGap(own.stone, FLOOR_LOOKS[kind].stone);
      assert.ok(off < 8, `${kind} at ${hexKey(h)} is ${off.toFixed(1)} from its kind`);
      stains.add(own.stain.toFixed(3));
    }
    assert.ok(stains.size > plan.floor.length / 2, `${kind}: every hex is marked alike`);
  }
  const h = plan.floor[3];
  assert.notDeepEqual(floorAt('court', h, site), floorAt('court', h, { q: site.q + 1, r: site.r }));
});
