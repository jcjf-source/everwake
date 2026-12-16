import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ruinInterior } from '../src/world/interiorGen.js';
import { FOG } from '../src/world/mapMemory.js';
import { hashCoords } from '../src/core/hash.js';
import { LOW, ROOM_KINDS, ruinFigures, ruinPlan } from '../src/render/interiorRuins.js';
import { buildModel, CARVED_KEYS, INTERIOR_MODEL_KEYS, MODEL_SCALE } from '../src/render/figureModels.js';
import { carvedDressings, FLAT_TOP } from '../src/render/carvedDressings.js';
import { bayLook, CRYPT_LIGHT, DRESSING_SORT, ROOM_DRESSINGS, roomDressings, roomPlaces } from '../src/render/ruinDressings.js';

/** What dresses a ruin's rooms (render/ruinDressings.js) and the models of it (render/carvedDressings.js). */
const KINDS = ['court', 'crypt', 'store', 'camp', 'chapel', 'guardroom'];
const NAMES = KINDS.slice(1);
const KEYS = Object.keys(DRESSING_SORT);
const SQ3 = Math.sqrt(3);
const at = (h) => ({ x: SQ3 * (h.q + h.r / 2), z: 1.5 * h.r });
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** The squash of the camera inside (interiorRuins.js INSIDE_SQUASH): a thing `h` high hides the ground for h / 0.52 behind it. */
const SQUASH = 0.52;

/** Ruins of every size and shape: rooms, rings, small and great. */
const RUINS = [];
for (const great of [false, true]) for (const rooms of [2, 3, 4]) for (const ring of [[], [0], [1, 4], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 5]]) {
  const site = { q: 3 * rooms - ring.length, r: ring.length * 5 - 7 };
  const layout = ruinInterior(99 + rooms, site, rooms, { ring, great });
  RUINS.push({ site, layout, plan: ruinPlan(layout) });
}
/** The site's dice for room `r`, as interiorRuins.js `dress` hands them over. */
const diceOf = (site, r) => (k, salt) => hashCoords(site.q * 97 + (r.index + 2) * 31 + k, site.r, salt);
/** Every hall of every ruin, dressed as each kind it could be: `{ ruin, room, name, list }`. */
const DRESSED = [];
for (const ruin of RUINS) {
  for (const room of ruin.plan.rooms) {
    if (!room.bays.length) continue;
    for (const name of room.kind === 'court' ? ['court'] : NAMES) {
      DRESSED.push({ ruin, room, name, list: roomDressings({ room, name, plan: ruin.plan, set: 'ashlar', done: false, roll: diceOf(ruin.site, room) }) });
    }
  }
}

const built = Object.fromEntries(KEYS.map((key) => [key, buildModel(key)]));
/** A model's corners as they stand in the room: `[x, y, z]`, for dressing `d`. */
function cornersOf(d) {
  const pos = built[d.key].getAttribute('position');
  const k = (MODEL_SCALE[d.key] ?? 1) * (d.extra.scale ?? 1);
  const c = Math.cos(d.turn);
  const s = Math.sin(d.turn);
  const out = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * k * (d.extra.sx ?? 1);
    const z = pos.getZ(i) * k;
    out.push([d.x + c * x + s * z, pos.getY(i) * k * (d.extra.sy ?? 1), d.z - s * x + c * z]);
  }
  return out;
}
const srgb = (v) => 255 * Math.max(0, v) ** (1 / 2.2);
/** The faces of a model: `{ area, rgb }` (0 to 255, as painted), without what glows only when lit. */
function facesOf(key) {
  const pos = built[key].getAttribute('position');
  const col = built[key].getAttribute('color');
  const out = [];
  for (let i = 0; i < pos.count; i += 3) {
    const p = [0, 1, 2].map((j) => [pos.getX(i + j), pos.getY(i + j), pos.getZ(i + j)]);
    const u = p[1].map((v, j) => v - p[0][j]);
    const w = p[2].map((v, j) => v - p[0][j]);
    const area = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
    out.push({ area, rgb: [srgb(col.getX(i)), srgb(col.getY(i)), srgb(col.getZ(i))] });
  }
  return out;
}

test('every model a room is dressed with is carved, built for inside, and what the figure shader draws', () => {
  const kit = { part: (g, c, glow = 0) => [g, c, false, glow], C: () => ({ r: 1, g: 1, b: 1 }), ico: () => null, octa: () => null };
  assert.deepEqual(Object.keys(carvedDressings(kit)).sort(), KEYS.slice().sort(), 'each carved model has its sort, and each sort its model');
  for (const key of KEYS) {
    assert.ok(CARVED_KEYS.includes(key) && INTERIOR_MODEL_KEYS.includes(key), `${key} is carved for inside`);
    const geo = built[key];
    const count = geo.getAttribute('position').count;
    for (const name of ['position', 'normal', 'color', 'aGlow']) assert.equal(geo.getAttribute(name)?.count, count, `${key} has ${name}`);
    assert.ok(count / 3 >= 60 && count / 3 <= 500, `${key} has ${count / 3} triangles`);
    for (const v of geo.getAttribute('position').array) assert.ok(Number.isFinite(v), `${key} has a place for every corner`);
    geo.computeBoundingBox();
    assert.ok(geo.boundingBox.min.y > -0.02, `${key} stands on the floor, not in it`);
  }
  for (const [name, recipe] of Object.entries(ROOM_DRESSINGS)) {
    for (const key of [...recipe.walls, ...recipe.floor, recipe.runner, recipe.beside, recipe.over].filter(Boolean)) assert.ok(KEYS.includes(key), `${name}'s ${key} is a model`);
  }
});

test('each face has one normal, and what lies flat faces up', () => {
  for (const key of KEYS) {
    const pos = built[key].getAttribute('position');
    const nor = built[key].getAttribute('normal');
    let up = 0;
    let all = 0;
    for (let i = 0; i < pos.count; i += 3) {
      assert.ok(Math.abs(Math.hypot(nor.getX(i), nor.getY(i), nor.getZ(i)) - 1) < 1e-3, `${key}: a normal of unit length`);
      for (const j of [1, 2]) assert.ok(Math.abs(nor.getX(i) - nor.getX(i + j)) + Math.abs(nor.getY(i) - nor.getY(i + j)) + Math.abs(nor.getZ(i) - nor.getZ(i + j)) < 1e-3, `${key}: flat-shaded`);
      const p = [0, 1, 2].map((j) => [pos.getX(i + j), pos.getY(i + j), pos.getZ(i + j)]);
      const u = p[1].map((v, j) => v - p[0][j]);
      const w = p[2].map((v, j) => v - p[0][j]);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      assert.ok(n[0] * nor.getX(i) + n[1] * nor.getY(i) + n[2] * nor.getZ(i) >= 0, `${key}: the normal is the way the corners turn`);
      const area = Math.hypot(...n) / 2;
      all += area;
      if (nor.getY(i) > 0.9) up += area;
    }
    const { sort } = DRESSING_SORT[key];
    if (sort === 'flat' || sort === 'beside') {
      assert.ok(up / all > 0.6, `${key} is mostly its top (${(up / all).toFixed(2)})`);
      built[key].computeBoundingBox();
      // (A tuft or a flower may stand on a patch of moss: all else of it lies low.)
      if (!key.startsWith('court')) assert.ok(built[key].boundingBox.max.y <= FLAT_TOP, `${key} lies flat`);
      assert.ok(built[key].boundingBox.min.y >= -0.012, `${key} lies on the paving, not in it`);
    }
  }
});

test('every kind of room is dressed, a plain room well and a heart at least along its walls', () => {
  const seen = new Set();
  for (const { room, name, list } of DRESSED) {
    seen.add(name);
    const min = room.heart ? 2 : 4;
    assert.ok(list.length >= min, `a ${name}${room.heart ? ' (heart)' : ''} has ${list.length} dressings`);
    assert.ok(list.length <= 30, `and not a heap of them (${list.length})`);
    for (const d of list) {
      assert.ok(KEYS.includes(d.key), `${d.key} is a model`);
      assert.ok(d.owners.length > 0 && d.owners.every((h) => room.hexes.some((x) => x.q === h.q && x.r === h.r)), `${d.key} belongs to floor of its own room`);
      assert.ok([d.x, d.z, d.turn].every(Number.isFinite));
    }
  }
  assert.deepEqual([...seen].sort(), KINDS.slice().sort());
});

test('a room not yet told, or of no kind known, gets nothing; and nothing is asked of the game', () => {
  const { plan, site } = RUINS[3];
  const room = plan.rooms.find((r) => r.kind === 'chamber');
  for (const name of [null, undefined, 'passage', 'vault']) assert.deepEqual(roomDressings({ room, name, plan, set: 'ashlar', done: false, roll: diceOf(site, room) }), []);
  assert.deepEqual(bayLook({ name: null, thing: 'candles', done: false, set: 'ashlar', heart: false }), {});
  // In the building itself: a chamber whose tell is not known holds nothing of these.
  const { layout } = RUINS[3];
  const untold = { layout, site, chambers: layout.chambers.map((c) => ({ ...c, opened: false, tell: null })) };
  const keys = new Set(ruinFigures(untold, { groundY: () => 0, stateAt: () => FOG.VISIBLE }).map((f) => f.key));
  for (const key of KEYS) if (!key.startsWith('court')) assert.equal(keys.has(key), false, `${key} in a room not told`);
  assert.ok(keys.has('courtIvy') || keys.has('courtMoss'), 'the court is always itself');
});

test('the same site is dressed the same every time, and another differently', () => {
  for (const { ruin, room, name, list } of DRESSED.slice(0, 40)) {
    assert.deepEqual(roomDressings({ room, name, plan: ruin.plan, set: 'ashlar', done: false, roll: diceOf(ruin.site, room) }), list);
  }
  const { ruin, room, name, list } = DRESSED.find((d) => d.name === 'crypt' && !d.room.heart);
  const other = roomDressings({ room, name, plan: ruin.plan, set: 'ashlar', done: false, roll: diceOf({ q: ruin.site.q + 9, r: ruin.site.r - 4 }, room) });
  assert.notDeepEqual(other, list);
  // (No dice of its own: the source has no Math.random.)
  assert.equal(/Math\.random/.test(String(roomDressings) + String(carvedDressings)), false);
});

test('nothing is set in a doorway, on a bay, on another thing, or against what stands at the room\'s middle', () => {
  let checked = 0;
  for (const { ruin, room, name, list } of DRESSED) {
    const ways = [...ruin.plan.doors, ruin.plan.gate].filter(Boolean);
    const rounds = [];
    for (const d of list) {
      const { sort, reach } = DRESSING_SORT[d.key];
      for (const b of room.bays) assert.ok(far(b, d) > 0.45, `${name}: ${d.key} on a bay (${far(b, d).toFixed(2)})`);
      const corners = cornersOf(d);
      for (const [x, , z] of corners) {
        // A doorway: its sill, a hex side long and 0.3 through (carvedRuinStone.js ruinSill), and the way through it.
        for (const w of ways) {
          const along = (x - w.x) * w.nz - (z - w.z) * w.nx;
          const through = (x - w.x) * w.nx + (z - w.z) * w.nz;
          assert.ok(Math.abs(along) > 0.5 || Math.abs(through) > 0.4, `${name}: ${d.key} in a doorway`);
        }
        // What stands in a bay stands within about 0.3 of its middle: nothing of a dressing that stands is in among it.
        if (sort !== 'onWall') for (const b of room.bays) assert.ok(Math.hypot(b.x - x, b.z - z) > 0.3, `${name}: ${d.key} reaches into a bay`);
        checked += 1;
      }
      // What stands keeps clear of what the room is about (figurePlace.js: 0.34 before its middle hex's middle) and of the court's fires.
      if (sort === 'spot') {
        const tells = room.kind === 'court' ? [{ x: room.at.x + 0.62, z: room.at.z - 0.12 }, { x: room.at.x - 0.62, z: room.at.z - 0.12 }] : [{ x: room.at.x, z: room.at.z - 0.34 }];
        for (const t of tells) assert.ok(far(t, d) >= reach + 0.3, `${name}: ${d.key} against what stands at the middle`);
      }
      // A heart's inlay (to 1.8 from its middle; a great hall's, to 2.5) has nothing lying on it.
      if (room.heart && sort !== 'wall') assert.ok(far(room.at, d) > (room.half > 3 ? 2.55 : 1.95), `${name}: ${d.key} on the heart's inlay`);
      if (room.heart) assert.notEqual(sort === 'flat' || sort === 'beside', true, `${name}: ${d.key} lies flat in a heart`);
      if (sort === 'spot' || sort === 'flat' || sort === 'beside') rounds.push({ x: d.x, z: d.z, reach, key: d.key });
      // Nothing is set at a hex's middle, flat or not (as tests/interiorRuins.test.js asks of every figure of a ruin).
      for (const h of ruin.plan.floor) assert.ok(far(at(h), d) > 0.6, `${name}: ${d.key} at a hex's middle`);
      if (d.key === 'chapelRunner') for (const t of [-1, -0.5, 0, 0.5, 1]) rounds.push({ x: d.x + Math.sin(d.turn) * t * 1.36, z: d.z + Math.cos(d.turn) * t * 1.36, reach: 0.34, key: d.key });
    }
    for (const a of rounds) for (const b of rounds) if (a.key !== b.key || (a !== b && a.key !== 'chapelRunner')) assert.ok(far(a, b) >= a.reach + b.reach - 0.031, `${name}: ${a.key} on ${b.key}`);
    // No two things against one length of wall.
    const hung = list.filter((d) => DRESSING_SORT[d.key].sort === 'wall');
    for (const a of hung) for (const b of hung) if (a !== b) assert.ok(far(a, b) > 0.9, `${name}: ${a.key} and ${b.key} on one wall`);
  }
  assert.ok(checked > 100000);
});

test(`nothing stands higher than ${LOW}, or hides the middle of a hex from any side`, () => {
  for (const { ruin, name, list } of DRESSED) {
    const mids = ruin.plan.floor.map(at);
    for (const d of list) {
      for (const [x, y, z] of cornersOf(d)) {
        assert.ok(y <= LOW, `${name}: ${d.key} stands ${y.toFixed(2)} high`);
        // A corner `y` up hides the ground for y / 0.52 behind it: no hex's middle lies that near.
        if (y < 0.03) continue;
        const near = Math.min(...mids.map((m) => Math.hypot(m.x - x, m.z - z)));
        assert.ok(y / SQUASH <= near + 0.02, `${name}: ${d.key} hides a hex's middle (${y.toFixed(2)} high, ${near.toFixed(2)} from it)`);
      }
    }
  }
});

test('the kinds of room differ in colour by a clear margin', () => {
  // The measure: all a kind's dressings, over every ruin here, as painted faces; each face's colour falls in one of
  // twelve hues (or in none, where it is too grey or too dark to have one), weighted by its area and how strong its
  // colour is. Two kinds differ by half the sum of the differences of their shares (0: the same; 1: nothing shared).
  const shares = {};
  const strongest = {};
  for (const kind of KINDS) {
    const bins = new Array(12).fill(0);
    let sum = 0;
    for (const { name, list } of DRESSED) {
      if (name !== kind) continue;
      for (const d of list) {
        const k = (d.extra.scale ?? 1) ** 2;
        for (const { area, rgb } of facesOf(d.key)) {
          const max = Math.max(...rgb);
          const min = Math.min(...rgb);
          if (max < 60 || max - min < 50) continue;
          const [r, g, b] = rgb;
          const hue = (max === r ? ((g - b) / (max - min) + 6) % 6 : max === g ? (b - r) / (max - min) + 2 : (r - g) / (max - min) + 4) * 60;
          const weight = area * k * ((max - min) / 255);
          bins[Math.floor(hue / 30) % 12] += weight;
          sum += weight;
        }
      }
    }
    assert.ok(sum > 0, `${kind} has colour`);
    shares[kind] = bins.map((v) => v / sum);
    strongest[kind] = shares[kind].indexOf(Math.max(...shares[kind]));
    if (process.env.DRESS_SHOW) console.log(kind.padEnd(10), shares[kind].map((v) => v.toFixed(2)).join(' '));
  }
  for (const a of KINDS) for (const b of KINDS) {
    if (a >= b) continue;
    const gap = shares[a].reduce((s, v, i) => s + Math.abs(v - shares[b][i]), 0) / 2;
    assert.ok(gap >= 0.4, `${a} and ${b} differ by ${gap.toFixed(2)} of their colour`);
  }
  // And each has a hue of its own that leads it: no two kinds are led by the same.
  assert.equal(new Set(Object.values(strongest)).size, KINDS.length, `leading hues ${JSON.stringify(strongest)}`);
  // The court is green: more than half of its colour.
  assert.ok(shares.court[2] + shares.court[3] + shares.court[4] > 0.5);
});

test('a room is given one light at most: a crypt\'s cold one', () => {
  for (const { name, list } of DRESSED) {
    const lights = list.filter((d) => d.extra.light);
    assert.ok(lights.length <= 1, `${name} has ${lights.length} lights`);
    if (name !== 'crypt') assert.equal(lights.length, 0, `${name} has a light`);
    for (const d of lights) {
      assert.equal(d.extra.light, CRYPT_LIGHT);
      assert.ok(d.extra.lit > 0, 'and it is lit, or it would not be chosen (glFigures.js fill)');
    }
    // What glows of itself does so only where it is told to: every other thing is unlit.
    for (const d of list) if (!['cryptLights', 'chapelGlass', 'courtPuddle'].includes(d.key)) assert.equal(d.extra.lit ?? 0, 0);
  }
  const [r, g, b] = [CRYPT_LIGHT.color >> 16, (CRYPT_LIGHT.color >> 8) & 255, CRYPT_LIGHT.color & 255];
  assert.ok(g > r * 1.5 && b > r * 1.5, 'cold: blue-green');
  // A crypt's candles burn cold, a chapel's gold; nothing else is given a light here.
  const cold = bayLook({ name: 'crypt', thing: 'candles', done: false, set: 'ashlar', heart: false });
  assert.ok(cold.tint[1] > cold.tint[0] * 1.5 && !cold.light);
  const gold = bayLook({ name: 'chapel', thing: 'candles', done: false, set: 'ashlar', heart: false });
  assert.ok(gold.tint[0] > gold.tint[2] * 1.3 && !gold.light);
  for (const name of KINDS) for (const thing of ['candles', 'urns', 'pew', 'crates']) assert.equal(bayLook({ name, thing, done: true, set: 'cloister', heart: true }).light, undefined);
});

test('a room\'s free places keep off its bays, doorways and corners', () => {
  for (const { plan } of RUINS) {
    const ways = [...plan.doors, plan.gate].filter(Boolean);
    for (const room of plan.rooms) {
      if (!room.bays.length) continue;
      const { walls, meets } = roomPlaces(room, plan);
      for (const w of walls) {
        assert.ok(plan.walls.some((v) => far(v, w) < 0.01), 'a length of wall');
        if (!w.end) {
          for (const b of room.bays) assert.ok(far(b, w) >= 0.95);
          for (const d of ways) assert.ok(far(d, w) >= 1.2);
          // Its front is turned into the room: a hex of the room's floor lies before it.
          assert.ok(room.hexes.some((h) => far(at(h), { x: w.x + w.nx * 0.866, z: w.z + w.nz * 0.866 }) < 0.05), 'floor before it');
        }
      }
      for (const p of meets) {
        assert.equal(p.owners.length, 3);
        for (const h of p.owners) assert.ok(Math.abs(far(at(h), p) - 1) < 0.01, 'where three hexes meet: 1 from the middle of each');
        for (const b of room.bays) assert.ok(far(b, p) > 0.75);
      }
    }
  }
});

test('in the building, a room\'s dressings show once its floor is seen and are of its kind', () => {
  const tells = Object.keys(ROOM_KINDS);
  let rooms = 0;
  for (const { layout, site, plan } of RUINS.slice(0, 12)) {
    const chambers = layout.chambers.map((c) => ({ ...c, opened: c.index % 2 === 1, tell: tells[(c.index + site.q + 20) % tells.length] }));
    const scene = { layout, site, chambers };
    const none = ruinFigures(scene, { groundY: () => 0, stateAt: () => FOG.UNKNOWN });
    assert.equal(none.filter((f) => KEYS.includes(f.key)).length, 0, 'nothing of a room not seen');
    const all = ruinFigures(scene, { groundY: () => 0, stateAt: () => FOG.VISIBLE }).filter((f) => KEYS.includes(f.key));
    for (const ch of chambers) {
      const room = plan.rooms.find((r) => r.kind === 'chamber' && r.index === ch.index);
      if (!room?.bays.length) continue;
      rooms += 1;
      const name = ROOM_KINDS[ch.tell].name;
      const mine = new Set(Object.values(ROOM_DRESSINGS[name]).flat().filter(Boolean));
      const here = all.filter((f) => Math.max(Math.abs(f.x - room.at.x), Math.abs(f.z - room.at.z)) < room.half + 0.3 && far(f, room.at) < room.half + 0.6 && mine.has(f.key));
      assert.ok(here.length >= 2, `a ${name} holds its own things (${here.length})`);
      for (const f of here) assert.equal(f.bright < 1, ch.opened, 'dimmer once the room has been gone through');
    }
    for (const f of all) assert.ok(f.veil >= 0 && f.veil <= 1 && f.y === 0);
  }
  assert.ok(rooms > 10);
});
