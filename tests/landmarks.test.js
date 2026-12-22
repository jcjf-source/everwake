import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COUNTRIES, COUNTRY_IDS } from '../src/data/countries.js';
import { WORLD } from '../src/data/expeditionTuning.js';
import { BASE_HEX_SIZE } from '../src/render/camera.js';
import { TILT_SQUASH, createTiltView } from '../src/render/tiltView.js';
import { buildModel, MODEL_KEYS } from '../src/render/figureModels.js';
import { hexWorld, landmarkBody, landmarkTop, mapFigures, siteModel } from '../src/render/figurePlace.js';
import { HEART, LANDMARKS, LANDMARK_CLEARING, LANDMARK_KEYS, landmarkModel } from '../src/render/landmarkSites.js';
import { MAX_MOTES, moteAttributes } from '../src/render/landmarkAir.js';
import { dressAt, LAYERS } from '../src/render/siteDressing.js';
import { FOG } from '../src/world/mapMemory.js';
import { hexNeighbors } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';

const models = new Map(LANDMARK_KEYS.map((key) => [key, buildModel(key)]));
const at = (type, country, left = 1) => ({ at: { q: 0, r: 0 }, poi: { type, country, q: 0, r: 0 }, left });
const viewAt = (size) => createTiltView({ x: 0, y: 0, zoom: size / BASE_HEX_SIZE }, 900, 600, () => 9);

/** Whether anything of `pos` stands before a point of something at depth `z`, seen at (x, y): both as the unturned map shows them. */
function hides(pos, x, y, z) {
  const up = (i) => pos.getY(i) - TILT_SQUASH * pos.getZ(i);
  for (let i = 0; i < pos.count; i += 3) {
    const [ax, bx, cx] = [pos.getX(i), pos.getX(i + 1), pos.getX(i + 2)];
    if (Math.min(ax, bx, cx) > x || Math.max(ax, bx, cx) < x) continue;
    const [ay, by, cy] = [up(i), up(i + 1), up(i + 2)];
    if (Math.min(ay, by, cy) > y || Math.max(ay, by, cy) < y) continue;
    const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(d) < 1e-9) continue;
    const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d;
    const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d;
    if (u < 0 || v < 0 || u + v > 1) continue;
    if (u * pos.getZ(i) + v * pos.getZ(i + 1) + (1 - u - v) * pos.getZ(i + 2) > z) return true;
  }
  return false;
}

/** How much (0…1) of someone standing at (x, z), `wide` to each side and `tall`, the model hides. */
function hidden(geo, x, z, wide, tall) {
  let n = 0; let all = 0;
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++, all++) if (hides(geo.attributes.position, x + wide * (i / 4 - 1), 0.05 + (tall - 0.05) * (j / 8) - TILT_SQUASH * z, z)) n++;
  return n / all;
}

test('every lair and lookout in the world has a model of its own country', () => {
  for (const id of COUNTRY_IDS) assert.ok(LANDMARKS[`lair_${id}`], `${id} has a lair`);
  for (const c of COUNTRIES) assert.equal(`lookout_${c.id}` in LANDMARKS, c.tier !== 'inner', `${c.id}'s lookout`);
  const world = createWorld('everwake', WORLD.radius);
  const marks = world.pois.filter((p) => p.type === 'lair' || p.type === 'lookout');
  assert.ok(marks.length > COUNTRY_IDS.length);
  for (const poi of marks) assert.equal(siteModel({ at: poi, poi, left: 1 }).key, `${poi.type}_${poi.country}`);
  for (const key of LANDMARK_KEYS) assert.ok(MODEL_KEYS.includes(key), key);
});

test('one used up still stands, its light lower; one of no known country has a model all the same', () => {
  const live = landmarkModel(at('lair', 'ashlands')); const spent = landmarkModel(at('lair', 'ashlands', 0));
  assert.equal(live.key, spent.key);
  assert.ok(spent.lit > 0 && spent.lit < live.lit);
  assert.ok(LANDMARKS[landmarkModel(at('lair', undefined)).key] && LANDMARKS[landmarkModel(at('lookout', 'greenwood')).key]);
});

test('a landmark stands far over every other site, on the ground, and near its own hex', () => {
  for (const [key, geo] of models) {
    const pos = geo.attributes.position;
    let top = -Infinity; let low = Infinity; let far = 0;
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i) + pos.getY(i) + pos.getZ(i)), `${key} is finite`);
      top = Math.max(top, pos.getY(i)); low = Math.min(low, pos.getY(i)); far = Math.max(far, Math.hypot(pos.getX(i), pos.getZ(i)));
    }
    assert.ok(top > 3.8 && top < 6.2, `${key} is ${top.toFixed(2)} tall`);
    assert.ok(Math.abs(top - LANDMARKS[key].top) < 0.5, `${key}: ${LANDMARKS[key].top} in the table, ${top.toFixed(2)} as built`);
    assert.ok(low < 0 && low > -0.65, `${key} goes ${low.toFixed(2)} into the ground`);
    assert.ok(far < LANDMARK_CLEARING[key.split('_')[0]], `${key} reaches ${far.toFixed(2)}`);
    assert.ok(pos.count / 3 < 18000, `${key}: ${pos.count / 3} triangles`);
    for (const v of geo.attributes.color.array) assert.ok(v >= 0 && v <= 1.001);
  }
});

test('whoever stands on a hex beside a landmark shows, and so does the wanderer in it', () => {
  for (const [key, geo] of models) {
    for (const h of hexNeighbors({ q: 0, r: 0 })) {
      const w = hexWorld(h);
      const part = hidden(geo, w.x, w.z, 0.32, 0.8);
      assert.ok(part < 0.5, `${key} hides ${(part * 100).toFixed(0)}% of one at ${h.q},${h.r}`);
    }
    const part = hidden(geo, 0, 0, 0.18, 0.75);
    assert.ok(part < 0.34, `${key} hides ${(part * 100).toFixed(0)}% of the wanderer in it`);
  }
});

test('the air about the landmarks is finite, hashed from where they stand, and has room for all in sight', () => {
  const room = () => ({ aFrom: new Float32Array(MAX_MOTES * 3), aGo: new Float32Array(MAX_MOTES * 3), aTint: new Float32Array(MAX_MOTES * 4), aLife: new Float32Array(MAX_MOTES * 4), aHow: new Float32Array(MAX_MOTES * 4) });
  for (const key of LANDMARK_KEYS) {
    const f = { key, x: 3, y: 0.2, z: -4, turn: 0.4, lit: 1, veil: 0 };
    const a = room(); const b = room();
    const n = moteAttributes([f], a);
    assert.ok(n > 10 && n <= MAX_MOTES / 3, `${key}: ${n}`);
    assert.equal(moteAttributes([f], b), n);
    assert.deepEqual(a, b);
    for (const list of Object.values(a)) assert.ok(list.every(Number.isFinite), key);
    assert.equal(moteAttributes([{ ...f, lit: 0 }], b), 0);
    assert.equal(moteAttributes(Array.from({ length: 30 }, (_, i) => ({ ...f, x: i })), b), MAX_MOTES);
  }
});

test('on the map a landmark carries its light, and no tree grows about it; another site wears its country', () => {
  const lair = at('lair', 'palereach'); const camp = { at: { q: 4, r: 0 }, poi: { type: 'camp', q: 4, r: 0 }, left: 1 };
  const cells = [lair.at, camp.at];
  const frame = {
    view: viewAt(47), cells, fog: { stateAt: () => FOG.VISIBLE },
    poiAt: (h) => [lair, camp].find((p) => p.at.q === h.q && p.at.r === h.r) ?? null, tileAt: () => ({ country: 'palereach', terrain: 'plains' }),
  };
  const { figures, clearings } = mapFigures(frame);
  const big = figures.find((f) => f.key === 'lair_palereach');
  assert.equal(big.light, LANDMARKS.lair_palereach.light);
  assert.equal(big.dress, undefined);
  assert.equal(clearings.filter((c) => c.radius === LANDMARK_CLEARING.lair).length, 18);
  const tent = figures.find((f) => f.key === 'camp');
  assert.equal(Math.floor(tent.dress), COUNTRY_IDS.length === LAYERS.length ? LAYERS.findIndex((l) => l.country === 'palereach') + 1 : -1);
});

test('a landmark\'s marks are over its top, not over whoever stands by it', () => {
  const view = viewAt(47);
  const top = landmarkTop(view, { q: 0, r: 0 }, at('lair', 'emberwood'));
  assert.ok(top.y < 300 - 47 * LANDMARKS.lair_emberwood.top);
  assert.ok(Math.abs(top.x - 450 - HEART.x * 47) < 60);
  assert.equal(landmarkTop(view, { q: 0, r: 0 }, at('camp', 'emberwood')), null);
  assert.equal(landmarkTop(view, { q: 0, r: 0 }, null), null);
});

test('a waystone is a landmark that wears its country, dark until it is attuned', () => {
  const stone = { ...at('waystone'), attuned: false };
  const draw = (p) => mapFigures({ view: viewAt(47), cells: [p.at], fog: { stateAt: () => FOG.VISIBLE }, poiAt: () => p, tileAt: () => ({ country: 'palereach', terrain: 'hills' }) });
  const { figures, clearings } = draw(stone);
  const dark = figures.find((f) => f.key === 'waystone');
  assert.equal(dark.lit, 0);
  assert.equal(dark.light, LANDMARKS.waystone.light);
  assert.ok(dark.dress > 0 && dark.tint);
  assert.equal(draw({ ...stone, attuned: true }).figures.find((f) => f.key === 'waystone').lit, 1);
  assert.equal(clearings.filter((c) => c.radius === LANDMARK_CLEARING.waystone).length, 18);
});

test('the outline the fog is kept off is that of the stone', () => {
  const view = viewAt(47);
  const h = { q: 0, r: 0 };
  const body = landmarkBody(view, h, at('waystone'));
  const ys = body.map((p) => p.y); const xs = body.map((p) => p.x);
  const top = landmarkTop(view, h, at('waystone'));
  assert.ok(Math.min(...ys) > top.y && Math.min(...ys) < top.y + 47 * 0.6, 'up to its head');
  assert.ok(Math.max(...ys) - Math.min(...ys) > 47 * 3, 'down to its foot');
  const wide = Math.max(...xs) - Math.min(...xs);
  assert.ok(wide > 47 && wide < 47 * 1.5, `${wide.toFixed(0)} wide`);
  for (let i = 0; i < body.length; i++) {
    const [a, b, c] = [body[i], body[(i + 1) % body.length], body[(i + 2) % body.length]];
    assert.ok((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) > 0, 'convex, in order');
  }
  assert.equal(landmarkBody(view, h, at('lookout', 'ashlands')), null);
  assert.equal(landmarkBody(view, h, null), null);
});

test('every country dresses its sites, each place a little differently, and never what is bare', () => {
  for (const id of COUNTRY_IDS) {
    const some = Array.from({ length: 40 }, (_, i) => dressAt(id, { q: i, r: -i * 2 }, 'camp'));
    const which = LAYERS.findIndex((l) => l.country === id) + 1;
    assert.ok(which > 0, id);
    for (const d of some) assert.ok(Math.floor(d.dress) === which && d.dress % 1 <= 0.951);
    assert.ok(new Set(some.map((d) => d.dress)).size > 20);
    assert.equal(dressAt(id, { q: 0, r: 0 }, 'pass'), null);
  }
  assert.equal(dressAt(null, { q: 0, r: 0 }, 'camp'), null);
});
