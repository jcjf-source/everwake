/**
 * How the seven countries look (render/countryLook.js and what reads it): every country has a whole look made of
 * shapes that exist, the colours and the light run into one another at a border without a seam, and ground that is
 * not known has no say in any of it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { COUNTRY_IDS } from '../src/data/countries.js';
import { TERRAIN_IDS } from '../src/data/terrain.js';
import { COUNTRY_LOOKS, LOOKS, countryBorders, countryIndex, easeLight, groundColour, lightAt, mixLights } from '../src/render/countryLook.js';
import { PROPS } from '../src/render/countryProps.js';
import { waterTone } from '../src/render/glTerrain.js';
import { TERRAIN_PALETTE, tileFill, tilePaletteIndex } from '../src/render/terrainStyle.js';

const DIRECTIONS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
const isColour = (c) => Array.isArray(c) && c.length === 3 && c.every((v) => Number.isFinite(v) && v >= 0 && v <= 255);

test('every country has a look: its ground, trees, strewn things, light and air', () => {
  assert.deepEqual(Object.keys(COUNTRY_LOOKS).sort(), [...COUNTRY_IDS].sort());
  const lightKeys = Object.keys(LOOKS[0].light).sort();
  for (const id of COUNTRY_IDS) {
    const look = COUNTRY_LOOKS[id];
    for (const terrain of TERRAIN_IDS.filter((t) => !/water/i.test(t))) assert.ok(isColour(groundColour(terrain, id)), `${id}: ${terrain}`);
    for (const stand of [...Object.values(look.trees), look.lone].filter(Boolean)) {
      assert.ok(Math.abs(stand.mix.reduce((s, m) => s + m.share, 0) - 1) < 1e-9, `${id}: the shares of its trees add up`);
      for (const m of stand.mix) { assert.ok(PROPS[m.kind], `${id}: ${m.kind}`); assert.ok(m.colours.every(isColour)); }
    }
    for (const s of look.strew) { assert.ok(PROPS[s.prop], `${id}: ${s.prop}`); assert.ok(s.colours.every(isColour)); }
    for (const piece of look.pieces) for (const [prop] of piece.parts) assert.ok(PROPS[prop], `${id}: ${prop}`);
    assert.deepEqual(Object.keys(look.light).sort(), lightKeys, `${id}: the same light as the others, to ease between`);
    assert.equal(look.air.length, 2, id);
  }
});

test('every shape can be built, and stands on the ground', () => {
  for (const [name, prop] of Object.entries(PROPS)) {
    const geo = prop.make();
    const at = geo.getAttribute('position');
    assert.ok(at.count > 0, name);
    for (const v of at.array) assert.ok(Number.isFinite(v), name);
    geo.computeBoundingBox();
    assert.ok(geo.boundingBox.min.y < 0.1, `${name} reaches the ground`);
    assert.ok(geo.boundingBox.max.y > 0.02, `${name} stands up from it`);
  }
});

test('two hexes agree about the corner between them, so a border has no seam', () => {
  // (Three countries, in stripes, with a wavering edge.)
  const countryAt = (q, r) => (q + (r & 1) < 0 ? 0 : q < 6 ? 3 : 5);
  const borderOf = countryBorders(countryAt);
  const weight = (cell, v) => { const w = {}; w[cell.a] = 1 - v; w[cell.b] = (w[cell.b] ?? 0) + v; return w; };
  let compared = 0;
  for (let q = -3; q <= 8; q++) {
    for (let r = -4; r <= 4; r++) {
      const mine = borderOf(q, r);
      for (const v of [mine.mid, ...mine.corners]) assert.ok(v >= 0 && v <= 1);
      DIRECTIONS.forEach(([dq, dr], k) => {
        const next = borderOf(q + dq, r + dr);
        if (next.a !== mine.a || next.b !== mine.b) return;
        // Corner k of this hex is corner k + 2 of the neighbour on its side k (both stand round the same three hexes).
        const here = weight(mine, mine.corners[k]);
        const there = weight(next, next.corners[(k + 2) % 6]);
        for (const c of Object.keys(here)) assert.ok(Math.abs(here[c] - there[c]) < 1e-9, `${q},${r} side ${k}`);
        compared += 1;
      });
    }
  }
  assert.ok(compared > 200);
  assert.deepEqual(borderOf(-6, 0).corners, [0, 0, 0, 0, 0, 0], 'deep in a country there is only it');
});

test('ground that is not known gives nothing away: not at a border, not in the light', () => {
  // Beyond q = 0 lies another country, unknown (−1).
  const known = (q) => (q <= 0 ? 2 : -1);
  const cell = countryBorders(known)(0, 0);
  assert.equal(cell.a, 2);
  assert.equal(cell.b, 2);
  const here = lightAt({ q: 0, r: 0 }, known);
  assert.equal(here.id, COUNTRY_IDS[2]);
  for (const [k, v] of Object.entries(LOOKS[2].light)) {
    if (Array.isArray(v)) v.forEach((x, i) => assert.ok(Math.abs(here.light[k][i] - x) < 1e-9, k));
    else assert.ok(Math.abs(here.light[k] - v) < 1e-9, k);
  }
  assert.equal(lightAt({ q: 1, r: 0 }, known), null);
});

test('the light turns from one country to the next by degrees, and eases to where it is going', () => {
  const [a, b] = [LOOKS[countryIndex('greenwood')].light, LOOKS[countryIndex('ashlands')].light];
  const half = mixLights([[a, 1], [b, 1]]);
  assert.ok(Math.abs(half.power - (a.power + b.power) / 2) < 1e-9);
  let last = null;
  for (let q = -6; q <= 6; q++) {
    const { light } = lightAt({ q, r: 0 }, (x) => (x < 0 ? countryIndex('greenwood') : countryIndex('ashlands')));
    const red = light.sun[1];
    if (last !== null) assert.ok((b.sun[1] - a.sun[1]) * (red - last) >= -1e-9, 'never turns back on the way');
    last = red;
  }
  const now = structuredClone(a);
  for (let i = 0; i < 200; i++) easeLight(now, b, 0.1);
  assert.ok(Math.abs(now.power - b.power) < 1e-6);
  assert.ok(Math.abs(now.sky[2] - b.sky[2]) < 1e-4);
  assert.notEqual(a.power, now.power, 'the table itself is not changed');
});

test('water takes the look of its country, and a mix of two between them', () => {
  const [a, b] = [COUNTRY_LOOKS.greenwood.water, COUNTRY_LOOKS.palereach.water];
  const from = waterTone(a);
  const to = waterTone(b);
  assert.equal(from.length, 12);
  waterTone(a, b, 0.5).forEach((v, i) => assert.ok(Math.abs(v - (from[i] + to[i]) / 2) < 1e-9));
  assert.deepEqual(waterTone(a, b, 0), from);
});

test('the flat view and the Map fill ground in its country\'s colour, shaded as ever', () => {
  const tile = (country, over = {}) => ({ q: 3, r: 5, terrain: 'grassland', elevation: 0.5, moisture: 0.5, country, ...over });
  const fills = COUNTRY_IDS.map((id) => tileFill(tile(id)));
  assert.equal(new Set(fills).size, COUNTRY_IDS.length, 'seven countries, seven colours');
  assert.equal(tileFill(tile('ashlands')), tileFill(tile('ashlands')));
  const plain = tile(undefined);
  assert.equal(tileFill(plain), TERRAIN_PALETTE[tilePaletteIndex(plain)], 'a tile of no country keeps the plain colours');
});
