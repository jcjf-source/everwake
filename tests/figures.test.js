import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMY_TYPES, ENEMY_TYPE_IDS, KEEPER_IDS } from '../src/data/enemies.js';
import { POI_TYPE_IDS } from '../src/data/pois.js';
import { drawRemains } from '../src/render/leadArt.js';
import { FOG } from '../src/world/mapMemory.js';
import { BASE_HEX_SIZE } from '../src/render/camera.js';
import { createTiltView, project } from '../src/render/tiltView.js';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createEnemyWalks, WALKERS } from '../src/render/enemyWalk.js';
import { MODEL_KEYS, CARVED_KEYS, buildModel, MODEL_IDLE, MODEL_SCALE, SOFT, SWING_PIVOT, LANTERN_AT, ORBIT, STANCES, stanceWeights } from '../src/render/figureModels.js';
import { parseGlb } from '../src/render/glbLoader.js';
import { STAND_INS } from '../src/render/modelStandIns.js';
import { LANDMARKS } from '../src/render/landmarkSites.js';
import { battleTileAt, lineupTiles } from '../src/render/battleArt.js';
import {
  mapFigures, battleFigures, battleBackdropFigures, nodeModel, NODE_OFFSET, poseAt, BATTLE_POSES, siteModel, siteAnchor, remainsAnchor, siteWorld, hexWorld, facingTurn, modelsAt, SITE_OFFSET, ENEMY_MODEL_TOP,
  BATTLE_REST, BATTLE_STANCES, ENEMY_BLOWS, PLAYER_STANCE, playerWalk, sanctuaryPieces, SANCTUARY_RING,
  IN_REACH, SIGHTED, ruinSet, ruinPieces,
} from '../src/render/figurePlace.js';
import { RUIN_SETS } from '../src/render/ruinSets.js';
import { standIn } from '../src/render/modelStandIns.js';
import { COUNTRY_SCALE } from '../src/render/countryModels.js';

const W = 900;
const H = 600;
/** A tilted view at hex size `size`, the ground everywhere 9 high. */
const viewAt = (size, heightAt = () => 9) => createTiltView({ x: 0, y: 0, zoom: size / BASE_HEX_SIZE }, W, H, heightAt);
const site = (type, q, r, extra = {}) => ({ at: { q, r }, poi: { type, q, r }, left: 1, ...extra });
/**
 * The box round a model as it is built: `{ min, max }`. With `moved` (a morph target's moves), round it in that pose.
 * (Not three's computeBoundingBox, which adds every pose of a model to the box.)
 */
function bounds(geo, moved = null) {
  const pos = geo.attributes.position;
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (let i = 0; i < pos.count; i++) {
    const at = { x: pos.getX(i) + (moved ? moved.getX(i) : 0), y: pos.getY(i) + (moved ? moved.getY(i) : 0), z: pos.getZ(i) + (moved ? moved.getZ(i) : 0) };
    for (const k of ['x', 'y', 'z']) { min[k] = Math.min(min[k], at[k]); max[k] = Math.max(max[k], at[k]); }
  }
  return { min, max };
}

test('every enemy type and every kind of site has a model', () => {
  for (const id of ENEMY_TYPE_IDS) assert.ok(MODEL_KEYS.includes(id), id);
  for (const type of POI_TYPE_IDS) {
    for (const left of [0, 1]) {
      const { key } = siteModel(site(type, 0, 0, { left }));
      if (type === 'pass') {
        const model = buildModel(key);
        assert.ok(model.attributes.position.count > 0, key);
        model.dispose();
      } else assert.ok(MODEL_KEYS.includes(key), `${type} left ${left}`);
    }
  }
  assert.ok(MODEL_KEYS.includes('player') && MODEL_KEYS.includes('sanctuary'));
});

test('every model stands on the ground and fits within its hex', () => {
  const creatures = new Set(['player', ...ENEMY_TYPE_IDS]);
  for (const key of MODEL_KEYS) {
    if (key in LANDMARKS) continue; // (Seen from afar, and spread over the hexes round theirs: landmarks.test.js.)
    const geo = buildModel(key);
    for (const name of ['position', 'normal', 'color', 'aGlow']) assert.ok(geo.attributes[name], `${key} ${name}`);
    const { min, max } = bounds(geo);
    const k = MODEL_SCALE[key] ?? 1;
    // A site may be sunk into its slab (a cave's mound); a creature stands on the ground.
    assert.ok(min.y > (creatures.has(key) ? -0.02 : -0.2), `${key} goes below the ground (${min.y})`);
    // A ship moves across the sea. Its beam fits one lane while its
    // bowsprit and mast can extend past the walking model's footprint.
    if (key.startsWith('coast:boat')) {
      assert.ok(min.y < 0 && max.y < 2.4, `${key} keel and mast`);
      assert.ok(Math.max(-min.z, max.z) < .87, `${key} beam`);
      assert.ok(min.x > -1.6 && max.x < 1.9, `${key} length`);
      continue;
    }
    // (A guardian stands far taller than anything else, and so do the posts of its stair, the waystone monolith and the sanctuary.)
    // (A ruin's pieces and the sanctuary's ring pieces stand over seven hexes, placed apart: figurePlace.js.)
    const great = key.startsWith('ruins') || (key.startsWith('sanctuary') && key !== 'sanctuary');
    // The quay spans a full hex and the lighthouse rises above the other roofs.
    const coast = key.startsWith('coast:');
    // (A keeper of the stair's seals stands taller than a beast too.)
    // (And a country's lord, which is long as well: it holds its lair, and nothing stands in the hex beside it but you.)
    const tall = ENEMY_TYPES[key]?.guardian || ENEMY_TYPES[key]?.keeper || ENEMY_TYPES[key]?.lord || key.startsWith('pass') || key === 'waystone' || key === 'sanctuary' || great;
    const height = key === 'coast:lighthouse' ? 2.2 : coast ? 1.5 : tall ? 1.9 : 1.3;
    assert.ok(max.y * k < height, `${key} is too tall (${max.y * k})`);
    // A creature stands in the middle of its hex (inner radius 0.87); a site's model, set back in it, must leave the middle clear.
    const reach = Math.max(-min.x, max.x, -min.z, max.z) * k;
    // (The sanctuary, waystone array and pass fill their hex; the sanctuary and waystone leave the middle clear for the player.)
    const limit = coast || key === 'sanctuary' || key === 'waystone' || key.startsWith('pass') ? 0.9 : ENEMY_TYPES[key]?.lord ? 1 : creatures.has(key) ? 0.87 : great ? 0.6 : 0.5;
    assert.ok(reach < limit, `${key} reaches ${reach.toFixed(2)} from its foot`);
  }
});

test('each enemy\'s health bar height matches its model', () => {
  for (const id of ENEMY_TYPE_IDS) {
    const geo = buildModel(id);
    const top = bounds(geo).max.y * (MODEL_SCALE[id] ?? 1);
    assert.ok(Math.abs(ENEMY_MODEL_TOP[id] - top) < 0.05, `${id}: table ${ENEMY_MODEL_TOP[id]}, model ${top.toFixed(2)}`);
  }
});

test('a site is drawn by what is left of it', () => {
  assert.deepEqual(siteModel(site('chest', 0, 0)), { key: 'chest', lit: 0, dim: false });
  assert.deepEqual(siteModel(site('chest', 0, 0, { left: 0 })), { key: 'chestOpen', lit: 0, dim: true });
  assert.equal(siteModel(site('camp', 0, 0)).lit, 1);
  assert.equal(siteModel(site('camp', 0, 0, { left: 0 })).lit, 0);
  assert.equal(siteModel(site('waystone', 0, 0, { left: 0, attuned: true })).lit, 1);
  assert.equal(siteModel(site('waystone', 0, 0, { attuned: false })).lit, 0);
  assert.equal(siteModel(site('waystone', 0, 0, { left: 0 })).dim, false);
});

test('a ruin is built of one set of pieces, and both sets are used', () => {
  const setOf = new Map(Object.entries(RUIN_SETS).flatMap(([set, parts]) => Object.values(parts).flat().map((key) => [key, set])));
  for (const key of setOf.keys()) assert.ok(MODEL_KEYS.includes(key), key);
  const seen = new Map();
  const used = new Set();
  for (let q = -12; q <= 12; q++) {
    for (let r = -12; r <= 12; r++) {
      for (const great of [false, true]) {
        const ring = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]].map(([dq, dr]) => ({ q: q + dq, r: r + dr }));
        const poi = { type: 'ruins', q, r, great, ring };
        const set = ruinSet(poi);
        const keys = [siteModel({ at: { q, r }, poi, left: 1 }).key, ...ruinPieces(poi).map((p) => p.key)];
        for (const key of keys) { assert.equal(setOf.get(key), set, `${key} at ${q},${r}`); used.add(key); }
        // Searched out, it is the same ruin; and drawn elsewhere (a fight's backdrop), it is still of its own set.
        assert.equal(siteModel({ at: { q, r }, poi, left: 0 }).key, keys[0]);
        for (const p of ruinPieces({ ...poi, q: 0, r: 0, ring: ring.map((h) => ({ q: h.q - q, r: h.r - r })) }, set)) assert.equal(setOf.get(p.key), set);
        seen.set(set, (seen.get(set) ?? 0) + 1);
      }
    }
  }
  for (const set of Object.keys(RUIN_SETS)) assert.ok(seen.get(set) > 300, `${set}: ${seen.get(set)} of 1250`);
  assert.equal(used.size, setOf.size, 'every piece is used somewhere');
});

test('a facing turn points a model built along +x the given way', () => {
  for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0.6, -0.8]]) {
    const t = facingTurn(dx, dz);
    // glKit Pool.add maps the model's +x to (cos t, −sin t) in (x, z).
    assert.ok(Math.abs(Math.cos(t) - dx / Math.hypot(dx, dz)) < 1e-9 && Math.abs(-Math.sin(t) - dz / Math.hypot(dx, dz)) < 1e-9);
  }
});

test('models stand in for the 2D art only where hexes are large enough', () => {
  assert.deepEqual(modelsAt(10), { player: false, enemies: false, sites: false, sanctuary: false, nodes: false });
  assert.deepEqual(modelsAt(12), { player: false, enemies: false, sites: false, sanctuary: true, nodes: true });
  assert.deepEqual(modelsAt(15), { player: true, enemies: true, sites: false, sanctuary: true, nodes: true });
  assert.deepEqual(modelsAt(40), { player: true, enemies: true, sites: true, sanctuary: true, nodes: true });
});

/** A map frame round the origin: a ruin at (2, 0) and a chest at (−1, 3), a wolf at (0, 2), the player at (0, 0). */
function frameAt(size, { fog = null, player = { q: 0, r: 0 }, enemies = null, playerMotion = null, playerCameFrom = null, usable = [] } = {}) {
  const cells = [];
  for (let q = -4; q <= 4; q++) for (let r = -4; r <= 4; r++) cells.push({ q, r });
  const sites = new Map([['2,0', site('ruins', 2, 0)], ['-1,3', site('chest', -1, 3, { left: 0 })]]);
  return {
    view: viewAt(size), cells, fog, sanctuary: null, player, playerMotion, playerCameFrom, usable,
    poiAt: (h) => sites.get(`${h.q},${h.r}`) ?? null,
    enemies: enemies ?? [{ position: { q: 0, r: 2 }, type: 'wolf', intent: 'approach' }],
  };
}

test('one model per grave, anchored to its light across terrain, zoom and camera rotation', () => {
  const at = { q: 1, r: -1 };
  const leads = { circles: [], remains: [at, { ...at }, { q: -1, r: 2 }] };
  const fog = { stateAt: (h) => h.q === -1 ? FOG.UNKNOWN : FOG.REMEMBERED };
  for (const angle of [0, Math.PI / 3, Math.PI, -Math.PI / 2]) {
    for (const zoom of [0.6, 1.33, 2.5]) {
      const view = createTiltView({ x: 0, y: 0, angle, zoom }, W, H, () => 21);
      const frame = { ...frameAt(view.size, { fog, player: at }), view, leads };
      const { figures, clearings } = mapFigures(frame);
      const graves = figures.filter((f) => f.key === 'remains');
      assert.equal(graves.length, 1, 'two falls on one hex and no figure on hidden ground');
      const [grave] = graves;
      assert.equal(grave.y, 21 / BASE_HEX_SIZE);
      assert.ok(grave.veil > 0 && grave.lit > 0);
      assert.ok(clearings.some((c) => c.x === grave.x && c.z === grave.z), 'trees stay off the cairn');
      const expected = project(view, grave.x * BASE_HEX_SIZE, grave.z * BASE_HEX_SIZE, grave.y * BASE_HEX_SIZE);
      assert.deepEqual(remainsAnchor(view, at), expected);
      const player = figures.find((f) => f.key === 'player');
      assert.ok(Math.hypot(player.x - grave.x, player.z - grave.z) > 0.4, 'room to stand on the same hex');
      assert.ok(!mapFigures({ ...frame, leads: { circles: [], remains: [] } }).figures.some((f) => f.key === 'remains'), 'gone when recovered');
    }
  }
});

test('a grave has one beam per known spot, clear of the wanderer, and leaves the atlas to its own pins', () => {
  const at = { q: 0, r: 0 };
  const view = { originX: 200, originY: 150, size: 32 };
  const frame = { view, width: 400, height: 300, leads: { remains: [at, { ...at }, { q: 10, r: 0 }] } };
  const beams = [];
  const gradient = { addColorStop() {} };
  let depth = 0;
  const ctx = new Proxy({
    createLinearGradient(x, y, x1, y1) { beams.push(Math.abs(y1)); return gradient; },
    createRadialGradient() { return gradient; },
    save() { depth++; }, restore() { depth--; },
  }, { get: (target, key) => target[key] ?? (() => {}) });
  drawRemains(ctx, frame);
  assert.equal(beams.length, 1, 'no duplicate or offscreen light');
  drawRemains(ctx, { ...frame, player: at });
  assert.ok(beams[1] > beams[0], 'raised above the gold pennant');
  drawRemains(ctx, { ...frame, overview: true });
  drawRemains(ctx, { ...frame, inside: true });
  drawRemains(ctx, { ...frame, fog: { stateAt: () => FOG.UNKNOWN } });
  drawRemains(ctx, { ...frame, leads: { remains: [] } });
  assert.equal(beams.length, 2);
  assert.equal(depth, 0, 'restored the overlay transform');
});

test('the map frame becomes figures: sites at the back of their hex with a clearing, enemies, the player', () => {
  const { figures, clearings } = mapFigures(frameAt(40));
  const by = (key) => figures.filter((f) => f.key === key);
  const [ruin] = figures.filter((f) => f.key.startsWith('ruins'));
  const c = hexWorld({ q: 2, r: 0 });
  assert.ok(Math.abs(ruin.x - (c.x + SITE_OFFSET.x)) < 1e-9 && Math.abs(ruin.z - (c.z + SITE_OFFSET.z)) < 1e-9);
  assert.equal(ruin.y, 9 / BASE_HEX_SIZE);
  assert.equal(by('chestOpen')[0].bright < 1, true, 'an emptied chest is dimmer');
  assert.equal(clearings.length, 2);
  assert.deepEqual(clearings.map((x) => `${x.at.q},${x.at.r}`).sort(), ['-1,3', '2,0']);
  const [wolf] = by('wolf');
  assert.equal(wolf.ghost, true);
  // The wolf at (0, 2) hunts the player at (0, 0): it faces back up the map.
  const p = hexWorld({ q: 0, r: 0 });
  const w = hexWorld({ q: 0, r: 2 });
  assert.ok(Math.abs(wolf.turn - facingTurn(p.x - w.x, p.z - w.z)) < 1e-9);
  const [me] = by('player');
  assert.equal(me.lamp, true);
  assert.equal(me.turn, -Math.PI / 2, 'standing still with no last step, the player faces the near edge');
});

test('a site in reach is lit a little, and no other', () => {
  const ruinOf = (frame) => mapFigures(frame).figures.find((f) => f.key.startsWith('ruins'));
  const far = ruinOf(frameAt(40));
  const near = ruinOf(frameAt(40, { usable: [{ q: 2, r: 0 }] }));
  assert.equal(far.bright, 1);
  assert.equal(far.tint, undefined);
  assert.equal(near.bright, IN_REACH.bright);
  assert.deepEqual(near.tint, IN_REACH.tint);
  assert.ok(IN_REACH.bright > 1 && IN_REACH.bright < 1.6, 'a soft lift, not a glare');
  const chest = mapFigures(frameAt(40, { usable: [{ q: 2, r: 0 }] })).figures.find((f) => f.key === 'chestOpen');
  assert.ok(chest.bright < 1 && !chest.tint, 'a site out of reach is as it was');
});

test('a site sighted from afar stands in the fog: its model, sunk and veiled, where it will stand', () => {
  const fog = { stateAt: (h) => (h.q >= 2 ? FOG.UNKNOWN : FOG.VISIBLE) };
  const frame = { ...frameAt(40, { fog }), sighted: [site('ruins', 2, 0), site('chest', -1, 3)] };
  const { figures, clearings } = mapFigures(frame);
  const ruins = figures.filter((f) => f.key.startsWith('ruins'));
  assert.equal(ruins.length, 1, 'once: unknown ground places no site of its own');
  const c = hexWorld({ q: 2, r: 0 });
  assert.ok(Math.abs(ruins[0].x - (c.x + SITE_OFFSET.x)) < 1e-9 && Math.abs(ruins[0].z - (c.z + SITE_OFFSET.z)) < 1e-9);
  assert.ok(Math.abs(ruins[0].y - (frame.view.heightAt({ q: 2, r: 0 }) / BASE_HEX_SIZE - SIGHTED.sink)) < 1e-9);
  assert.equal(ruins[0].veil, SIGHTED.veil);
  assert.ok(ruins[0].bright < 1);
  assert.ok(clearings.every((x) => x.at.q < 2), 'and it clears nothing');
  assert.equal(figures.filter((f) => f.key.startsWith('chest')).length, 1, 'a sighted site whose ground is known is drawn as any site');
  assert.deepEqual(mapFigures({ ...frameAt(10, { fog }), sighted: frame.sighted }).figures, [], 'no models at small sizes');
});

test('small hexes keep the 2D tokens: no models', () => {
  const { figures, clearings } = mapFigures(frameAt(10));
  assert.deepEqual(figures, []);
  assert.deepEqual(clearings, []);
});

test('nothing is placed on unknown ground, and remembered sites are veiled', () => {
  const fog = { stateAt: (h) => (h.q === 2 ? FOG.REMEMBERED : h.r === 3 ? FOG.UNKNOWN : FOG.VISIBLE) };
  const { figures } = mapFigures(frameAt(40, { fog }));
  assert.equal(figures.filter((f) => f.key === 'chestOpen').length, 0);
  assert.ok(figures.find((f) => f.key.startsWith('ruins')).veil > 0);
});

test('the player glides between hexes facing the way it walks, with a hop', () => {
  const from = { q: 0, r: 0 };
  const to = { q: 1, r: 0 };
  const mid = mapFigures(frameAt(40, { player: to, playerMotion: { from, to, t: 0.5 } })).figures.find((f) => f.key === 'player');
  const a = hexWorld(from);
  const b = hexWorld(to);
  assert.ok(Math.abs(mid.x - (a.x + b.x) / 2) < 1e-9);
  assert.ok(mid.y > 9 / BASE_HEX_SIZE, 'off the ground mid-step');
  assert.ok(Math.abs(mid.turn - facingTurn(1, 0)) < 1e-9, 'facing east');
  const after = mapFigures(frameAt(40, { player: to, playerCameFrom: from })).figures.find((f) => f.key === 'player');
  assert.ok(Math.abs(after.turn - facingTurn(1, 0)) < 1e-9, 'still facing east after the step');
});

test('a site\'s marks are drawn where its model stands', () => {
  const view = viewAt(40);
  const h = { q: 3, r: -1 };
  const w = siteWorld(view, h, 0.5);
  const want = project(view, w.x * BASE_HEX_SIZE, w.z * BASE_HEX_SIZE, w.y * BASE_HEX_SIZE);
  const got = siteAnchor(view, h, 0.5);
  assert.ok(Math.abs(got.x - want.x) < 1e-9 && Math.abs(got.y - want.y) < 1e-9);
  assert.ok(siteAnchor(view, h, 0.5).y < siteAnchor(view, h).y, 'lifted marks are higher on screen');
});

test('in a battle the two sides face each other, and a struck figure is lit and knocked back', () => {
  const enemies = [{ id: 7, type: 'boar', at: { q: 2, r: 0 } }];
  const [me, boar] = battleFigures(() => 0, { q: 0, r: 0 }, enemies);
  assert.equal(me.key, 'player');
  assert.ok(Math.abs(Math.cos(me.turn) - 1) < 1e-9 && Math.abs(Math.cos(boar.turn) + 1) < 1e-9);
  const [, hit] = battleFigures(() => 0, { q: 0, r: 0 }, enemies, new Map([[7, 0.5]]));
  assert.ok(hit.x > boar.x, 'pushed away from the player');
  assert.ok(hit.bright > 1);
});

test('in a battle an enemy carries itself for what it means to do', () => {
  const at = { q: 2, r: 0 };
  // (A flock: it has no stances of its own, so the figure itself is moved for every pose.)
  const stand = (pose, live) => battleFigures(() => 0, { q: 0, r: 0 }, [{ id: 7, type: 'crows', at, pose }], new Map(), live)[1];
  const idle = stand('idle');
  // About to strike: nearer you, out of the line and tipped forward; a heavy blow more so, larger and reddened.
  const attack = stand('attack');
  const heavy = stand('heavy');
  assert.ok(attack.x < idle.x && attack.z > idle.z && attack.lean === 0, 'towards you, upright');
  assert.ok(heavy.x < attack.x && heavy.lean === 0 && heavy.sy > 1 && heavy.tint[0] > heavy.tint[2]);
  // Winding up: drawn back and low. A counter: side on and cold. Off balance: rocked back.
  const wind = stand('windUp');
  assert.ok(wind.x > idle.x && wind.sy < 1);
  const counter = stand('counter');
  assert.ok(counter.turn !== idle.turn && counter.tint[2] > counter.tint[0]);
  assert.ok(stand('open').lean < 0);
  // Without motion a pose is the same whenever it is drawn; with it, a counter still does not move.
  assert.deepEqual(stand('circle', { t: 1 }), stand('circle', { t: 9 }));
  assert.notDeepEqual(stand('circle', { t: 1, motion: true }), stand('circle', { t: 2, motion: true }));
  assert.deepEqual(stand('counter', { t: 1, motion: true }), stand('counter', { t: 2, motion: true }));
  // A channel swells and brightens as it nears its end.
  assert.ok(poseAt('channel', 0, false, { progress: 1 }).lit > poseAt('channel', 0, false, { progress: 0.5 }).lit);
  assert.deepEqual(poseAt('nonsense'), poseAt('idle'));
  assert.ok(Object.isFrozen(BATTLE_POSES));
});

test('all gathering spots stand in their hexes as models with three variants and a spent state', () => {
  const node = (kind, left = 2, at = { q: 1, r: 1 }) => ({ at, node: { kind }, left });
  assert.ok(/^looseStone[BC]?$/.test(nodeModel(node('looseStone')).key));
  assert.equal(nodeModel(node('looseStone')).dim, false);
  assert.deepEqual(nodeModel(node('berryBushes', 0)), { key: 'berryBushesBare', dim: true }, 'a picked bush is bare');
  assert.equal(nodeModel(node('looseStone', 0)).key, 'looseStoneTaken', 'the stones are gone');
  assert.equal(nodeModel(node('herbPatch', 0)).key, 'herbPatchCut', 'the herbs are cut');
  assert.ok(/^deadfall[BC]?$/.test(nodeModel(node('deadfall')).key));
  assert.deepEqual(nodeModel(node('deadfall', 0)), { key: 'deadfallCleared', dim: true }, 'cleared deadfall shows chips');
  assert.ok(/^fishShoal[BC]?$/.test(nodeModel(node('fishShoal')).key));
  assert.deepEqual(nodeModel(node('fishShoal', 0)), { key: 'fishShoalStill', dim: true }, 'a fished-out shoal leaves still ripples');
  for (const kind of ['looseStone', 'herbPatch', 'berryBushes', 'deadfall', 'fishShoal']) {
    const seen = new Set();
    for (let q = -4; q <= 4; q++) {
      const m = nodeModel(node(kind, 2, { q, r: q * 2 - 1 }));
      assert.ok(MODEL_KEYS.includes(m.key), m.key);
      seen.add(m.key);
    }
    assert.equal(seen.size, 3, `${kind} uses all 3 variants across hexes`);
    assert.ok(MODEL_KEYS.includes(nodeModel(node(kind, 0)).key), `${kind} spent`);
  }
  const nodes = new Map([['1,1', node('herbPatch')], ['-2,1', node('fishShoal')]]);
  const frame = { ...frameAt(40), nodeAt: (h) => nodes.get(`${h.q},${h.r}`) ?? null };
  const { figures, clearings } = mapFigures(frame);
  const [herb] = figures.filter((f) => f.key.startsWith('herbPatch'));
  const c = hexWorld({ q: 1, r: 1 });
  assert.ok(Math.abs(herb.x - (c.x + NODE_OFFSET.x)) < 1e-9 && Math.abs(herb.z - (c.z + NODE_OFFSET.z)) < 1e-9);
  assert.ok(clearings.some((x) => x.at.q === 1 && x.at.r === 1), 'trees keep off it');
  assert.equal(figures.filter((f) => f.key.startsWith('fishShoal')).length, 1, 'fish shoal placed as 3D model');
  assert.equal(mapFigures({ ...frameAt(10), nodeAt: frame.nodeAt }).figures.length, 0, 'small hexes keep the glyphs');
});

test('Blender GLB pack contains every model and supports dynamic wanderer cloak/lantern tinting', () => {
  const glb = parseGlb(gunzipSync(readFileSync(new URL('../assets/models/everwake-figures.glb.gz', import.meta.url))));
  for (const key of MODEL_KEYS) assert.ok(glb.has(key) || key in STAND_INS || key in LANDMARKS || CARVED_KEYS.includes(key), `GLB contains ${key}`);
  for (const id of KEEPER_IDS) assert.ok(glb.has(id) && buildModel(id).attributes.position.count > 0, `${id} is in Blender GLB pack`);
  const moss = buildModel('player:moss:amber');
  const oxblood = buildModel('player:oxblood:wisp');
  assert.equal(moss.attributes.position.count, oxblood.attributes.position.count);
  assert.ok(moss.attributes.position.count === glb.get('player').pos.length / 3, 'uses Blender player geometry');
  let diff = 0;
  for (let i = 0; i < moss.attributes.color.array.length; i++) {
    if (Math.abs(moss.attributes.color.array[i] - oxblood.attributes.color.array[i]) > 1e-3) diff++;
  }
  assert.ok(diff > 30, 'cloak and lantern vertices re-tint dynamically');
  assert.ok(oxblood.attributes.aGlow.array.some((v) => v > 0.9), 'lantern keeps full emissive glow');
});

test("the wanderer's soft parts: the cloak's skirt and the hood, and nothing that should hold still", () => {
  const geo = buildModel('player:moss:amber');
  const pos = geo.attributes.position;
  const soft = geo.attributes.aSoft;
  const { role } = parseGlb(gunzipSync(readFileSync(new URL('../assets/models/everwake-figures.glb.gz', import.meta.url)))).get('player');
  let hem = 0; let hood = 0; let low = 0; let band = 0; let lantern = 0;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const h = soft.getX(i); const k = soft.getY(i);
    assert.ok(h >= 0 && h <= 1 && k >= 0 && k <= 1 && soft.getZ(i) >= 0, 'only the hem, the hood and the lantern are the shader\'s: the legs and arms are the model\'s poses');
    if (h > 0) { hem++; assert.ok(y < SOFT.waist, 'the skirt is below the waist'); assert.equal(soft.getZ(i), 0, 'the lantern is not cloth'); }
    if (k > 0) { hood++; assert.ok(y > SOFT.collar, 'the hood is above the collar'); assert.equal(h, 0); }
    if (h > 0.8) low++;
    if (soft.getZ(i) > 0) { lantern++; assert.equal(h + k, 0); }
    if (h > 0 && role[i] === 5) band++;
    // What is not cloth holds still below the collar: the legs, the pack, the staff, the hands.
    if (role[i] === 0 && y < SOFT.collar) assert.equal(h + k, 0, 'not cloth');
    // And the staff's head, beside the hood, does not turn with it.
    if (pos.getZ(i) > 0.12) assert.equal(k, 0, 'the staff does not look about');
  }
  assert.ok(lantern > 20, 'the lantern is marked to swing');
  assert.ok(hem > 100 && hood > 100 && low > 20, 'both are there, and the hem moves most');
  assert.ok(band >= 40, 'the pale edging of the skirt goes with it');
  // Another model has none.
  assert.equal(buildModel('wolf').attributes.aSoft, undefined);
});

test('on the map the wanderer is at rest standing and not gliding; in a fight it keeps a little of it', () => {
  const still = mapFigures(frameAt(40)).figures.find((f) => f.key === 'player');
  assert.equal(still.rest, 1);
  const to = { q: 1, r: 0 };
  const mid = mapFigures(frameAt(40, { player: to, playerMotion: { from: { q: 0, r: 0 }, to, t: 0.5 } })).figures.find((f) => f.key === 'player');
  assert.equal(mid.rest, 0);
  const [me, foe] = battleFigures(() => 0, { q: 0, r: 0 }, [{ id: 1, type: 'wolf', at: { q: 2, r: 0 } }]);
  assert.equal(me.rest, BATTLE_REST);
  assert.equal(foe.rest, undefined);
});

test('in a fight the wanderer stands, guards while it holds block, and strikes as it lunges', () => {
  const foes = [{ id: 1, type: 'wolf', at: { q: 2, r: 0 } }];
  const me = (live) => battleFigures(() => 0, { q: 0, r: 0 }, foes, new Map(), live)[0];
  assert.equal(me().stance, 0, 'standing');
  const guard = me({ guard: true });
  assert.equal(guard.stance, PLAYER_STANCE.guard);
  assert.equal(guard.rest, 0, 'it does not look about behind its staff');
  assert.equal(guard.x, me().x, 'where it stood');
  const blow = me({ guard: true, lunges: new Map([['player', 0.5]]) });
  assert.equal(blow.stance, PLAYER_STANCE.blow, 'a blow comes before the guard');
  assert.ok(blow.x > me().x && blow.x - me().x < 0.34, 'it goes forward, less far than an enemy: the model steps into the blow itself');
  assert.equal(me({ falls: new Map([['player', 0.5]]) }).stance, 0, 'falling, it does neither');
  // The places are the model's own.
  const spec = STANCES.player;
  assert.deepEqual(Object.keys(stanceWeights(spec, PLAYER_STANCE.guard)), ['block']);
  assert.deepEqual(Object.keys(stanceWeights(spec, PLAYER_STANCE.blow)), ['strike']);
});

test('the sanctuary occupies 7 hexes: its central plaza plus six surrounding arches, stones and braziers', () => {
  const origin = { q: 0, r: 0 };
  const pieces = sanctuaryPieces(origin);
  assert.equal(pieces.filter((p) => p.key === 'sanctuaryArch').length, 3);
  assert.equal(pieces.filter((p) => p.key === 'sanctuaryStones').length, 3);
  assert.equal(pieces.filter((p) => p.key === 'sanctuaryBrazier').length, 6);
  // Every outer piece stands in one of the 6 neighbour hexes, clear of each neighbour's centre.
  const ringHexes = new Set(pieces.map((p) => `${p.at.q},${p.at.r}`));
  assert.equal(ringHexes.size, 6);
  for (const p of pieces) assert.ok(Math.hypot(p.x, p.z) >= SANCTUARY_RING.wall - 1e-6);

  const frame = { ...frameAt(40), sanctuary: origin, poiAt: () => null, enemies: [] };
  const { figures, clearings } = mapFigures(frame);
  assert.equal(figures.filter((f) => f.key === 'sanctuary').length, 1);
  assert.equal(figures.filter((f) => f.key === 'sanctuaryArch').length, 3);
  assert.equal(figures.filter((f) => f.key === 'sanctuaryStones').length, 3);
  assert.equal(figures.filter((f) => f.key === 'sanctuaryBrazier').length, 6);
  // All 7 hexes (centre + 6 neighbours) have clearings so trees keep off the sanctuary.
  const cleared = new Set(clearings.map((c) => `${c.at.q},${c.at.r}`));
  assert.ok(cleared.has('0,0'));
  for (const h of ringHexes) assert.ok(cleared.has(h), `neighbour ${h} cleared`);
});

test('the wanderer is baked in poses: its idle, a walk and a run once round, its guard, its blow and its fall', () => {
  const spec = STANCES.player;
  const geo = buildModel('player:moss:amber');
  const names = geo.userData.morphs;
  const wanted = [spec.sway, ...spec.track.map(([, name]) => name).filter(Boolean), ...spec.walk.poses, ...spec.run.poses, ...spec.fall.poses];
  for (const name of wanted) assert.ok(names.includes(name), `the pack has the pose ${name}`);
  assert.equal(names.length, wanted.length, 'and no other');
  const pose = (name) => geo.morphAttributes.position[names.indexOf(name)];
  const stand = bounds(geo);
  assert.ok(Math.abs(stand.min.y) < 0.01 && stand.max.y > 0.65 && stand.max.y < 0.75, 'standing, its feet on the ground');
  // The idle: it moves, but not far, and its feet stay put.
  const sway = pose(spec.sway);
  let far = 0;
  for (let i = 0; i < sway.count; i++) far = Math.max(far, Math.hypot(sway.getX(i), sway.getY(i), sway.getZ(i)));
  assert.ok(far > 0.004 && far < 0.06, `the idle moves, but not far (${far.toFixed(3)})`);
  assert.ok(Math.abs(bounds(geo, sway).min.y) < 0.01);
  // The walk and the run: each pose on the ground (a run may leave it a little), over the hex's centre,
  // a small step on from the one before, and the legs change places in half a round. The run goes further.
  const low = (a, b) => {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < a.count; i++) {
      if (geo.attributes.position.getY(i) > 0.2) continue;
      sum += Math.abs(a.getX(i) - b.getX(i));
      count++;
    }
    return sum / count;
  };
  const widest = {};
  for (const gait of ['walk', 'run']) {
    const { poses, stride } = spec[gait];
    assert.equal(poses.length, 12);
    widest[gait] = 0;
    poses.forEach((name, i) => {
      const box = bounds(geo, pose(name));
      assert.ok(box.min.y > -0.045 && box.min.y < 0.04, `${name} is on the ground (${box.min.y.toFixed(3)})`);
      assert.ok(box.max.y > 0.55 && box.max.y < 0.75, `${name} is upright`);
      const next = low(pose(name), pose(poses[(i + 1) % poses.length]));
      assert.ok(next > 0.002 && next < (gait === 'run' ? 0.13 : 0.09), `${name}: the next pose is a step on (${next.toFixed(3)})`);
      widest[gait] = Math.max(widest[gait], low(pose(name), pose(poses[(i + poses.length / 2) % poses.length])));
    });
    assert.ok(stride > 0.2 && stride < 1, `${gait}: a stride`);
  }
  assert.ok(widest.walk > 0.05, `the legs change places (${widest.walk.toFixed(3)})`);
  assert.ok(widest.run > 0.05 && spec.run.stride > spec.walk.stride, 'the run goes further than the walk');
  // A quarter round on, the right leg (z above 0) is forward and the left back; half a round later, the other way.
  const boots = (name) => {
    const p = pose(name);
    const at = { left: 0, right: 0, nl: 0, nr: 0 };
    for (let i = 0; i < p.count; i++) {
      if (geo.attributes.position.getY(i) > 0.08 || Math.abs(geo.attributes.position.getZ(i)) > 0.14 || geo.attributes.aSoft.getZ(i) > 0) continue;
      if (geo.attributes.position.getZ(i) > 0) { at.right += p.getX(i); at.nr++; } else { at.left += p.getX(i); at.nl++; }
    }
    return { left: at.left / at.nl, right: at.right / at.nr };
  };
  assert.ok(boots('walk3').right > 0.03 && boots('walk3').left < -0.03, 'walk3: the right boot leads');
  assert.ok(boots('walk9').left > 0.03 && boots('walk9').right < -0.03, 'walk9: the left boot leads');
  // The guard is low; the blow lifts the staff high, then reaches far forward with it, feet on the ground throughout.
  const at = (name) => bounds(geo, pose(name));
  assert.ok(at('block').max.y < stand.max.y - 0.015 && Math.abs(at('block').min.y) < 0.01, 'the guard is low');
  assert.ok(at('windup').max.y > stand.max.y + 0.15, 'the staff is lifted over the shoulder');
  assert.ok(at('strike').max.x > stand.max.x + 0.3 && at('strike').max.y < at('windup').max.y - 0.2, 'and brought down in front');
  for (const name of ['up1', 'windup', 'swing1', 'swing2', 'strike', 'recover']) assert.ok(Math.abs(at(name).min.y) < 0.01, `${name}: its feet are on the ground`);
  // The track: the guard one way, the blow the other, and round to standing again.
  assert.deepEqual(spec.track.map(([, name]) => name), ['block', null, 'up1', 'windup', 'swing1', 'swing2', 'strike', 'recover', null]);
  assert.equal(spec.track.at(-1)[0], spec.wrap);
  assert.ok(spec.wrapFrom > 0 && spec.wrapFrom < 1 && spec.ease > 0 && spec.swaySeconds > 0);
  assert.deepEqual(stanceWeights(spec, 0), {}, 'standing');
  assert.deepEqual(stanceWeights(spec, spec.wrap), {}, 'and standing again past the blow');
  assert.deepEqual(stanceWeights(spec, 1.25), { strike: 0.5, recover: 0.5 });
  // The fall: every pose on the ground; on its knees by the middle, and at the end lying low, forward of where it stood,
  // the staff and the lantern down with it. Each pose is a step on from the one before.
  const falls = spec.fall.poses;
  assert.equal(falls.length, 16);
  for (const name of falls) assert.ok(Math.abs(at(name).min.y) < 0.01, `${name} is on the ground`);
  const kneels = at(falls[9]);
  const lies = at(falls.at(-1));
  assert.ok(lies.max.y < 0.3, `fallen, it lies low (${lies.max.y.toFixed(3)})`);
  assert.ok(lies.max.x > stand.max.x + 0.3, 'forward of where it stood');
  const hood = (name) => {
    // (The hood: the top of the standing figure's body, not its staff or its lantern.)
    const p = pose(name);
    let sum = 0;
    let count = 0;
    for (let i = 0; i < p.count; i++) {
      if (geo.attributes.aSoft.getY(i) <= 0) continue;
      sum += geo.attributes.position.getY(i) + p.getY(i);
      count++;
    }
    return sum / count;
  };
  assert.ok(hood(falls[9]) < hood(falls[0]) - 0.1 && hood(falls[9]) > hood(falls.at(-1)) + 0.2, 'on its knees between standing and lying');
  assert.ok(kneels.max.y > 0.55, 'and still leaning on its staff');
  // Through the fall it takes only the fall's poses: standing at 0, the last of them at 1.
  assert.deepEqual(stanceWeights(spec, 0, 0, null, 0), {}, 'standing as the fall begins');
  assert.deepEqual(stanceWeights(spec, PLAYER_STANCE.guard, 3, { phase: 0.25, amount: 1 }, 1), { fall16: 1 }, 'down, whatever else is asked');
  assert.deepEqual(stanceWeights(spec, 0, 0, null, 0.5 / 16), { fall1: 0.5 });
  assert.deepEqual(stanceWeights(spec, 0, 0, null, 8.25 / 16), { fall8: 0.75, fall9: 0.25 });
  assert.deepEqual(stanceWeights(spec, 0, 0, null, 7), { fall16: 1 }, 'and no further');
  assert.deepEqual(stanceWeights(STANCES.hound, 0, 0, null, 0.5), {}, 'a model with no fall of its own takes none');
  // The lantern's light goes with the lantern: forward with the right leg, back with the left.
  const moves = geo.userData.lanternMoves;
  for (const name of names) assert.equal(moves[name].length, 3);
  assert.ok(moves.walk3[0] > 0.005 && moves.walk9[0] < moves.walk3[0], 'the lantern arm swings with the right leg');
});

test('the wanderer walks, and on a long walk runs: the same point of the round, in the run\'s poses', () => {
  const spec = STANCES.player;
  const close = (a, b) => Math.abs(a - b) < 1e-9;
  const w = stanceWeights(spec, 0, 0, { phase: 0.25, amount: 1, run: 0 });
  assert.deepEqual(w, { walk3: 1 });
  const half = stanceWeights(spec, 0, 0, { phase: 3.5 / 12, amount: 1, run: 0.5 });
  assert.deepEqual(Object.keys(half).sort(), ['run3', 'run4', 'walk3', 'walk4']);
  for (const k of Object.keys(half)) assert.ok(close(half[k], 0.25), k);
  assert.deepEqual(stanceWeights(spec, 0, 0, { phase: 0.25, amount: 1, run: 1 }), { run3: 1 });
  const slow = stanceWeights(spec, 0, 3, { phase: 0.25, amount: 0.5, run: 1 });
  assert.ok(close(slow.run3, 0.5) && slow.sway >= 0 && slow.sway <= 0.5, 'half a run, and no more than half the idle');
  assert.deepEqual(stanceWeights(spec, 0, 0, { phase: 1.25, amount: 1 }), { walk3: 1 }, 'the phase goes round');
  // A model with no run takes none (the Hound).
  assert.deepEqual(stanceWeights(STANCES.hound, 0, 0, { phase: 0.25, amount: 1, run: 1 }), { walk2: 1 });
  // The carriage's stride (render/gait.js, a phase in radians) is the model's walk.
  assert.equal(playerWalk(null), null);
  assert.equal(playerWalk({ phase: 1, amount: 0, run: 0 }), null);
  assert.deepEqual(playerWalk({ phase: Math.PI, amount: 0.8, run: 0.5 }), { phase: 0.5, amount: 0.8, run: 0.5 });
});

test('the wanderer holds its lantern out in front: the model has it where LANTERN_AT says, ahead of the boots', () => {
  const geo = buildModel('player:moss:amber');
  const pos = geo.attributes.position;
  const soft = geo.attributes.aSoft;
  let n = 0; let x = 0; let top = -1; let toe = -1;
  for (let i = 0; i < pos.count; i++) {
    if (soft.getZ(i) > 0) { n++; x += pos.getX(i); top = Math.max(top, pos.getY(i)); }
    else if (pos.getY(i) < 0.05 && Math.abs(pos.getZ(i)) < 0.14) toe = Math.max(toe, pos.getX(i)); // (the boots: the staff's foot is further out)
  }
  assert.ok(Math.abs(x / n - LANTERN_AT.x) < 0.02, 'the lantern hangs under the hand');
  assert.ok(Math.abs(top - SWING_PIVOT.y) < 0.02, 'from where it swings');
  assert.ok(LANTERN_AT.x > 0.09 && LANTERN_AT.x < 0.2 && LANTERN_AT.x > toe - 0.03, 'out in front, about over the toes');
  assert.ok(LANTERN_AT.y > 0.2 && LANTERN_AT.y < 0.35, 'below the belt, clear of the ground');
});

test('the Stair-warden is baked in several poses: behind its shield it steps forward, winding up it draws back and lifts the hammer', () => {
  const spec = STANCES.stairWarden;
  const geo = buildModel('stairWarden');
  const names = geo.userData.morphs;
  const wanted = [spec.sway, ...spec.track.map(([, name]) => name).filter(Boolean)];
  for (const name of wanted) assert.ok(names.includes(name), `the pack has the pose ${name}`);
  assert.equal(geo.morphAttributes.position.length, names.length);
  assert.equal(geo.morphTargetsRelative, true);
  const moved = (name) => geo.morphAttributes.position[names.indexOf(name)];
  for (const name of wanted) assert.equal(moved(name).count, geo.attributes.position.count, `${name} moves every vertex of the model`);
  const stand = bounds(geo);
  const mean = (name) => { const m = moved(name); let x = 0; for (let i = 0; i < m.count; i++) x += m.getX(i); return x / m.count; };
  // Every pose stands on the ground.
  for (const name of wanted) assert.ok(Math.abs(bounds(geo, moved(name)).min.y) < 0.02, `${name} keeps its feet on the ground`);
  // The idle's other pose is a small shift of the weight.
  const sway = bounds(geo, moved(spec.sway));
  assert.ok(Math.abs(sway.max.y - stand.max.y) < 0.02 && Math.abs(mean(spec.sway)) < 0.02);
  // The block: forward as a whole, the shield out in front (low, so the face shows over it: standing, the
  // hammer already points forward nearly as far), the helm lower as it leans.
  const block = bounds(geo, moved('block'));
  assert.ok(mean('block') > 0.04, 'it steps forward');
  assert.ok(block.max.x > stand.max.x + 0.01, 'the shield is held out');
  assert.ok(block.max.y < stand.max.y - 0.02, 'leaning into it');
  // The wind-up: the arm lifts forwards first (the hammer out in front), goes over the head, and ends
  // with the elbow folded and the hammer back behind the shoulder, the whole figure drawn back.
  const wind = bounds(geo, moved('windup'));
  assert.ok(mean('windup') < -0.02, 'it draws back');
  assert.ok(bounds(geo, moved('up2')).max.x > stand.max.x + 0.1, 'the arm lifts forwards');
  assert.ok(bounds(geo, moved('up3')).max.y > stand.max.y + 0.1, 'the hammer goes over the head');
  assert.ok(wind.min.x < stand.min.x - 0.05, 'and ends back over the shoulder');
  // Its stones are marked to circle the head, and only they are; another model has no poses.
  const soft = geo.attributes.aSoft;
  let stones = 0; let shield = 0;
  for (let i = 0; i < soft.count; i++) {
    assert.ok(soft.getX(i) === 0 && soft.getZ(i) === 0 && soft.getY(i) <= 0);
    if (soft.getY(i) === -1) { stones++; assert.ok(geo.attributes.position.getY(i) > 0.6, 'a stone is up by the head'); }
    if (soft.getY(i) === -2) shield++;
  }
  assert.ok(shield > 200 && shield < soft.count / 3, `its shield is marked, to be let go of (${shield})`);
  assert.ok(stones > 200, `the rune stones (${stones})`);
  assert.ok(Math.abs(ORBIT.x) < 0.1 && Math.abs(ORBIT.z) < 0.1 && ORBIT.rate !== 0, 'about the head, which is over the feet');
  assert.equal(buildModel('crows').userData.morphs, undefined);
});

test('each country beast and lord has a model of its own, with every pose its fight asks for, none of them under the ground', () => {
  for (const key of Object.keys(COUNTRY_SCALE)) {
    assert.ok(ENEMY_TYPES[key], `${key} is an enemy`);
    assert.equal(standIn(key), key, `${key} is drawn as itself`);
    const spec = STANCES[key];
    const geo = buildModel(key);
    const names = geo.userData.morphs;
    for (const name of [spec.sway, ...spec.track.map(([, pose]) => pose).filter(Boolean)]) {
      assert.ok(names.includes(name), `${key}: the pack has the pose ${name}`);
      const moved = geo.morphAttributes.position[names.indexOf(name)];
      assert.equal(moved.count, geo.attributes.position.count, `${key}: ${name} moves every vertex of the model`);
      assert.ok(bounds(geo, moved).min.y > -0.03, `${key}: ${name} stays above the ground`);
    }
  }
});

test('the Barrow King and the wight lift their swords to parry and swing them through a full arc', () => {
  for (const key of ['barrowKing', 'wight']) {
    const geo = buildModel(key);
    const spec = STANCES[key];
    const { position, aGlow } = geo.attributes;
    const moved = (name) => geo.morphAttributes.position[geo.userData.morphs.indexOf(name)];
    // The point reaches furthest forward at full extension. Follow that same
    // vertex and the top of the glowing inlay (below the belt at rest).
    const strike = moved('strike');
    const reach = (i) => position.getX(i) + strike.getX(i);
    let tip = 0; let inlay = -1;
    for (let i = 0; i < position.count; i++) {
      if (reach(i) > reach(tip)) tip = i;
      if (aGlow.getX(i) > 0.6 && position.getY(i) < 0.4 && (inlay < 0 || position.getY(i) > position.getY(inlay))) inlay = i;
    }
    assert.ok(inlay >= 0, `${key} has a lit blade`);
    const at = (i, stance) => {
      const p = [position.getX(i), position.getY(i), position.getZ(i)];
      for (const [name, weight] of Object.entries(stanceWeights(spec, stance))) {
        const d = moved(name);
        p[0] += d.getX(i) * weight; p[1] += d.getY(i) * weight; p[2] += d.getZ(i) * weight;
      }
      return p;
    };
    if (key === 'barrowKing') assert.ok(Math.abs(position.getY(tip)) < 0.01, 'the King rests the point on the ground');
    assert.ok(at(tip, -1)[1] > 0.6, `${key} lifts the point to guard`);
    assert.ok(at(tip, 1)[0] < 0, `${key} draws it back behind the shoulder`);
    assert.ok(at(tip, 2)[0] > 0.65, `${key} cuts out in front`);
    // Blending two poses shortens a turning blade most at their midpoint.
    const length = (stance) => {
      const a = at(tip, stance); const b = at(inlay, stance);
      return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    };
    const full = length(0);
    for (let i = 1; i < spec.track.length; i++) {
      const [s] = spec.track[i];
      assert.ok(Math.abs(length(s) - full) < 0.001, `${key} keeps the blade rigid at ${s}`);
      assert.ok(length((s + spec.track[i - 1][0]) / 2) > full * 0.85, `${key} follows the arc into ${s}`);
    }
  }
});

test('the Thorn-keeper is baked in several poses: behind its shield it steps forward, striking it levels its spear out in front', () => {
  const spec = STANCES.thornKeeper;
  const geo = buildModel('thornKeeper');
  const names = geo.userData.morphs;
  const wanted = [spec.sway, ...spec.track.map(([, name]) => name).filter(Boolean)];
  for (const name of wanted) assert.ok(names.includes(name), `the pack has the pose ${name}`);
  const moved = (name) => geo.morphAttributes.position[names.indexOf(name)];
  for (const name of wanted) assert.equal(moved(name).count, geo.attributes.position.count, `${name} moves every vertex of the model`);
  const stand = bounds(geo);
  const mean = (name) => { const m = moved(name); let x = 0; for (let i = 0; i < m.count; i++) x += m.getX(i); return x / m.count; };
  for (const name of wanted) assert.ok(Math.abs(bounds(geo, moved(name)).min.y) < 0.02, `${name} keeps its feet on the ground`);
  // The block: a step forward as a whole, the shield out in front.
  const block = bounds(geo, moved('block'));
  assert.ok(mean('block') > 0.04, 'it steps forward');
  assert.ok(block.max.x > stand.max.x + 0.08, 'the shield is held out in front');
  // The aim: the spear levelled, its point well out in front of where anything stands in the idle, and
  // no higher than the antlers; the body itself drawn back.
  const aim = bounds(geo, moved('aim'));
  assert.ok(aim.max.x > stand.max.x + 0.15, 'the spear points forward');
  assert.ok(aim.max.y < stand.max.y + 0.02, 'levelled, not held up');
  assert.ok(mean('aim') < mean('block') - 0.05, 'drawn back, where the block steps in');
  // On the way up the spear is never flung far overhead.
  for (const name of ['up1', 'up2', 'up3']) assert.ok(bounds(geo, moved(name)).max.y < stand.max.y + 0.05, name);
});

test('the Hound is baked standing, in its idle\'s other pose and round its walk: it sways on its feet, and its legs pass each other as it walks', () => {
  const spec = STANCES.hound;
  const geo = buildModel('hound');
  const names = geo.userData.morphs;
  assert.deepEqual([...names].sort(), [spec.sway, ...spec.walk.poses, ...spec.track.map(([, name]) => name).filter(Boolean)].sort(), 'the pack has the idle\'s other pose, the walk\'s and the fight\'s, and only them');
  assert.deepEqual(stanceWeights(spec, 0), {}, 'standing, it is the model as built');
  assert.ok(Math.abs(stanceWeights(spec, 0, spec.swaySeconds / 2)[spec.sway] - 1) < 1e-9);
  assert.ok(spec.ease > 0);
  const moved = geo.morphAttributes.position[names.indexOf(spec.sway)];
  assert.equal(moved.count, geo.attributes.position.count);
  // The walk: every pose on the ground and about over the hex's centre (it walks on the spot); each is a
  // small step on from the one before, and somewhere in the round the legs are far from where they are half a round on.
  const pose = (name) => geo.morphAttributes.position[names.indexOf(name)];
  const n = spec.walk.poses.length;
  let widest = 0;
  const legsApart = (a, b) => {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < a.count; i++) {
      if (geo.attributes.position.getY(i) > 0.2) continue;
      sum += Math.abs(a.getX(i) - b.getX(i));
      count++;
    }
    return sum / count;
  };
  for (let i = 0; i < n; i++) {
    const p = pose(spec.walk.poses[i]);
    const box = bounds(geo, p);
    assert.ok(Math.abs(box.min.y) < 0.02, `walk${i} keeps a foot on the ground`);
    assert.ok(Math.abs((box.min.x + box.max.x) / 2) < 0.08, `walk${i} stays over its hex`);
    const next = legsApart(p, pose(spec.walk.poses[(i + 1) % n]));
    assert.ok(next > 0.002 && next < 0.06, `walk${i}: the next pose is a small step on (${next.toFixed(3)})`);
    widest = Math.max(widest, legsApart(p, pose(spec.walk.poses[(i + n / 2) % n])));
  }
  assert.ok(widest > 0.06, `the legs change places (${widest.toFixed(3)})`);
  assert.ok(spec.walk.stride > 0.1 && spec.walk.stride < 0.6);
  const stand = bounds(geo);
  const sway = bounds(geo, moved);
  assert.ok(Math.abs(sway.min.y) < 0.02, 'its feet stay on the ground');
  assert.ok(Math.abs(sway.max.y - stand.max.y) < 0.03, 'about as tall');
  let far = 0;
  for (let i = 0; i < moved.count; i++) far = Math.max(far, Math.hypot(moved.getX(i), moved.getY(i), moved.getZ(i)));
  assert.ok(far > 0.01 && far < 0.15, `it moves, but not far (${far.toFixed(3)})`);
  // Its eyes burn.
  const glow = geo.attributes.aGlow;
  let lit = 0;
  for (let i = 0; i < glow.count; i++) if (glow.getX(i) > 0.5) lit++;
  assert.ok(lit > 0, 'the eyes glow');
});

test('the adder is baked coiled, in its idle\'s other pose and in its fight\'s: it sways where it lies, and does not walk', () => {
  const spec = STANCES.adder;
  const geo = buildModel('adder');
  const names = geo.userData.morphs;
  const fight = spec.track.map(([, name]) => name).filter(Boolean);
  assert.deepEqual([...names].sort(), [spec.sway, ...fight].sort(), 'the pack has the idle\'s other pose and the fight\'s, and only them');
  assert.equal(spec.walk, undefined);
  assert.equal(WALKERS.adder, undefined);
  assert.ok(spec.ease > 0 && spec.swaySeconds > 0);
  const moved = geo.morphAttributes.position[names.indexOf(spec.sway)];
  assert.equal(moved.count, geo.attributes.position.count);
  const stand = bounds(geo);
  const sway = bounds(geo, moved);
  assert.ok(Math.abs(sway.min.y) < 0.02, 'its coils stay on the ground');
  assert.ok(Math.abs(sway.max.y - stand.max.y) < 0.03, 'about as tall');
  // The coils lie still and the reared neck moves: what is low moves less than what is high.
  let low = 0;
  let high = 0;
  for (let i = 0; i < moved.count; i++) {
    const d = Math.hypot(moved.getX(i), moved.getY(i), moved.getZ(i));
    if (geo.attributes.position.getY(i) < stand.max.y * 0.3) low = Math.max(low, d); else high = Math.max(high, d);
  }
  assert.ok(high > 0.005 && high < 0.12 && low < high, `the neck moves, the coils less (${high.toFixed(3)}, ${low.toFixed(3)})`);
  const glow = geo.attributes.aGlow;
  let lit = 0;
  for (let i = 0; i < glow.count; i++) if (glow.getX(i) > 0.3) lit++;
  assert.ok(lit > 0, 'the eyes glow');
});

test('the Hound fights in poses: its forearms crossed before its face a step back, its arm drawn out wide, and a swipe that goes round', () => {
  const spec = STANCES.hound;
  const geo = buildModel('hound');
  const names = geo.userData.morphs;
  const moved = (name) => geo.morphAttributes.position[names.indexOf(name)];
  const fight = spec.track.map(([, name]) => name).filter(Boolean);
  for (const name of fight) assert.ok(Math.abs(bounds(geo, moved(name)).min.y) < 0.02, `${name} keeps its feet on the ground`);
  const stand = bounds(geo);
  // The guard: narrower (the arms are in before the body), no taller, and its back foot behind where it stood.
  const block = bounds(geo, moved('block'));
  assert.ok(block.max.z - block.min.z < (stand.max.z - stand.min.z) * 0.7, 'the arms are drawn in across the body');
  assert.ok(block.max.y < stand.max.y, 'hunched behind them');
  assert.ok(block.min.x < stand.min.x - 0.005, 'a short step back');
  // The wind-up reaches out to its right and behind; the swing passes out wide; the strike lands out in front.
  const windup = bounds(geo, moved('windup'));
  assert.ok(windup.min.x < stand.min.x - 0.08, 'the arm is drawn back');
  assert.ok(Math.min(...['windup', 'swing1'].map((n) => bounds(geo, moved(n)).min.z)) < stand.min.z - 0.12, 'and out wide, on its left: the side a fight is seen from');
  const strike = bounds(geo, moved('strike'));
  assert.ok(strike.max.x > stand.max.x + 0.15, 'the blow lands well out in front');
  assert.ok(Math.max(...['swing2', 'swing3'].map((n) => bounds(geo, moved(n)).max.x)) >= strike.max.x - 0.03, 'the arm sweeps round the front');
  // The track ends standing again, and is gone round once the blow is under way.
  const track = spec.track;
  assert.ok(track[track.length - 1][0] === spec.wrap && track[track.length - 1][1] === null);
  assert.ok(spec.wrapFrom > BATTLE_STANCES.hound.attack && spec.wrapFrom < ENEMY_BLOWS.hound.stance, 'holding the arm back is not yet the blow');
  assert.deepEqual(Object.keys(stanceWeights(spec, ENEMY_BLOWS.hound.stance)), ['strike']);
  assert.deepEqual(Object.keys(stanceWeights(spec, BATTLE_STANCES.hound.attack)), ['windup']);
  assert.deepEqual(Object.keys(stanceWeights(spec, BATTLE_STANCES.hound.counter)), ['block']);
  // In a fight: its hackles (a counter) are the block, a blow it means the arm drawn back, and the lunge is the swipe.
  const fig = (pose, live) => battleFigures(() => 0, { q: 0, r: 0 }, [{ id: 7, type: 'hound', at: { q: 2, r: 0 }, pose }], new Map(), live)[1];
  assert.equal(fig('idle').stance, 0);
  assert.equal(fig('counter').stance, -1);
  assert.equal(fig('attack').stance, 1);
  assert.equal(fig('attack', { lunges: new Map([[7, 0.5]]) }).stance, ENEMY_BLOWS.hound.stance);
  // Walking on the map it takes no stance: only the walk's poses.
  assert.deepEqual(Object.keys(stanceWeights(spec, 0, 0, { phase: 0, amount: 1 })), [spec.walk.poses[0]]);
});

test('the adder and the Stone-keeper fight in poses: the adder draws its neck back, rears and bites; the keeper holds its slab out, lifts it point down and drives the point down in front', () => {
  for (const key of ['adder', 'stoneKeeper']) {
    const spec = STANCES[key];
    const geo = buildModel(key);
    const names = geo.userData.morphs;
    const moved = (name) => geo.morphAttributes.position[names.indexOf(name)];
    const fight = spec.track.map(([, name]) => name).filter(Boolean);
    for (const name of fight) {
      assert.equal(moved(name).count, geo.attributes.position.count);
      assert.ok(Math.abs(bounds(geo, moved(name)).min.y) < 0.02, `${key} ${name}: on the ground`);
    }
    const track = spec.track;
    assert.ok(track[track.length - 1][0] === spec.wrap && track[track.length - 1][1] === null);
    assert.ok(spec.wrapFrom > BATTLE_STANCES[key].attack && spec.wrapFrom < ENEMY_BLOWS[key].stance, `${key}: holding is not yet the blow`);
    assert.ok(spec.ease > 0);
    assert.deepEqual(Object.keys(stanceWeights(spec, ENEMY_BLOWS[key].stance)), ['strike']);
    assert.deepEqual(Object.keys(stanceWeights(spec, BATTLE_STANCES[key].attack)), ['windup']);
    assert.deepEqual(Object.keys(stanceWeights(spec, BATTLE_STANCES[key].guard)), ['block']);
    const fig = (pose, live) => battleFigures(() => 0, { q: 0, r: 0 }, [{ id: 7, type: key, at: { q: 2, r: 0 }, pose }], new Map(), live)[1];
    assert.equal(fig('idle').stance, 0);
    assert.equal(fig('guard').stance, -1);
    assert.equal(fig('attack').stance, 1);
    assert.equal(fig('attack', { lunges: new Map([[7, 0.5]]) }).stance, ENEMY_BLOWS[key].stance);
  }
  const pose = (key, name) => {
    const geo = buildModel(key);
    return bounds(geo, name ? geo.morphAttributes.position[geo.userData.morphs.indexOf(name)] : null);
  };
  // The adder: lower on its guard, and its head drawn back; its bite reaches well past its coils.
  assert.ok(pose('adder', 'block').max.y < pose('adder').max.y - 0.03, 'the adder sinks to guard');
  assert.ok(pose('adder', 'strike').max.x > pose('adder').max.x + 0.06, 'its bite reaches out in front');
  // The Stone-keeper: the slab out in front on its guard, lifted upright (its point still to the ground) as it means to strike, and driven down in front for the blow.
  const keeper = pose('stoneKeeper');
  assert.ok(pose('stoneKeeper', 'block').max.x > keeper.max.x + 0.03, 'the slab is held out in front');
  const lifted = pose('stoneKeeper', 'windup');
  assert.ok(lifted.max.y > keeper.max.y * 1.08, 'the slab is lifted over its head');
  assert.ok(lifted.max.y < keeper.max.y * 1.2 && lifted.max.x < keeper.max.x + 0.06, 'and is still upright: it is not swung up over the head');
  assert.ok(pose('stoneKeeper', 'strike').max.x > keeper.max.x + 0.12 && pose('stoneKeeper', 'strike').max.y < keeper.max.y + 0.01, 'and comes down in front');
  // It is stone: it has no idle of its own, and the shader does not make it breathe.
  assert.equal(STANCES.stoneKeeper.sway, undefined);
  assert.equal(MODEL_IDLE.stoneKeeper.breath, 0);
  assert.deepEqual(stanceWeights(STANCES.stoneKeeper, 0, 3), {});
});

test('the husk fights in poses: down behind its shield with its hands on it, its arms opened wide, and its chest thrust forward', () => {
  const spec = STANCES.husk;
  const geo = buildModel('husk');
  const names = geo.userData.morphs;
  const moved = (name) => geo.morphAttributes.position[names.indexOf(name)];
  const fight = spec.track.map(([, name]) => name).filter(Boolean);
  assert.deepEqual([...names].sort(), [spec.sway, ...fight].sort(), 'the pack has the idle\'s other pose and the fight\'s, and only them');
  for (const name of [spec.sway, ...fight]) {
    assert.equal(moved(name).count, geo.attributes.position.count);
    assert.ok(Math.abs(bounds(geo, moved(name)).min.y) < 0.02, `${name}: on the ground`);
  }
  const stand = bounds(geo);
  const width = (b) => b.max.z - b.min.z;
  // The shield never moves: nothing is ever further forward than it stands.
  for (const name of [spec.sway, ...fight]) assert.ok(Math.abs(bounds(geo, moved(name)).max.x - stand.max.x) < 0.005, `${name}: the shield stands where it stood`);
  // The idle's other pose is a small one, and its own.
  assert.ok(Math.abs(bounds(geo, moved(spec.sway)).max.y - stand.max.y) < 0.03 && width(bounds(geo, moved(spec.sway))) < width(stand) + 0.03, 'it sways where it stands');
  assert.equal(MODEL_IDLE.husk.breath, 0);
  // The guard: lower, and no wider (the hands are still on the shield).
  const block = bounds(geo, moved('block'));
  assert.ok(block.max.y < stand.max.y - 0.04, 'down behind the shield');
  assert.ok(width(block) < width(stand) + 0.02, 'its hands stay on the shield');
  // The arms open wide, pose by pose, and are widest for the blow.
  const open = ['up1', 'up2', 'up3', 'windup'].map((name) => width(bounds(geo, moved(name))));
  for (let i = 1; i < open.length; i++) assert.ok(open[i] > open[i - 1], 'the arms open all the way');
  assert.ok(open[3] > width(stand) * 2, 'spread wide');
  assert.ok(width(bounds(geo, moved('strike'))) >= open[3] - 0.01, 'and still wide as it strikes');
  // The track ends standing again, and is gone round once the blow is under way.
  const track = spec.track;
  assert.ok(track[track.length - 1][0] === spec.wrap && track[track.length - 1][1] === null);
  assert.ok(spec.wrapFrom > BATTLE_STANCES.husk.attack && spec.wrapFrom < ENEMY_BLOWS.husk.stance, 'holding its arms wide is not yet the blow');
  assert.deepEqual(Object.keys(stanceWeights(spec, ENEMY_BLOWS.husk.stance)), ['strike']);
  assert.deepEqual(Object.keys(stanceWeights(spec, BATTLE_STANCES.husk.attack)), ['windup']);
  assert.deepEqual(Object.keys(stanceWeights(spec, BATTLE_STANCES.husk.guard)), ['block']);
  const fig = (pose, live) => battleFigures(() => 0, { q: 0, r: 0 }, [{ id: 7, type: 'husk', at: { q: 2, r: 0 }, pose }], new Map(), live)[1];
  assert.equal(fig('idle').stance, 0);
  assert.equal(fig('guard').stance, -1);
  assert.equal(fig('attack').stance, 1);
  assert.equal(fig('attack', { lunges: new Map([[7, 0.5]]) }).stance, ENEMY_BLOWS.husk.stance);
});

test('the skeleton fights in poses: low behind its shield a step forward, its sword lifted over the shoulder, and a cut that goes round', () => {
  const spec = STANCES.skeleton;
  const geo = buildModel('skeleton');
  const names = geo.userData.morphs;
  const moved = (name) => geo.morphAttributes.position[names.indexOf(name)];
  const fight = spec.track.map(([, name]) => name).filter(Boolean);
  assert.deepEqual([...names].sort(), [spec.sway, ...fight].sort(), 'the pack has the idle\'s other pose and the fight\'s, and only them');
  for (const name of [spec.sway, ...fight]) {
    assert.equal(moved(name).count, geo.attributes.position.count);
    assert.ok(Math.abs(bounds(geo, moved(name)).min.y) < 0.02, `${name}: on the ground`);
  }
  const stand = bounds(geo);
  // The idle's other pose is a small one, and its own: the shader's breathing is off.
  const sway = bounds(geo, moved(spec.sway));
  assert.ok(Math.abs(sway.max.y - stand.max.y) < 0.03 && Math.abs(sway.max.x - stand.max.x) < 0.03, 'it sways where it stands');
  assert.equal(MODEL_IDLE.skeleton.breath, 0);
  // The guard: lower, and narrower (the shield is brought in from its left side to before the body, the sword drawn in).
  const block = bounds(geo, moved('block'));
  assert.ok(block.max.y < stand.max.y - 0.03, 'low behind the shield');
  assert.ok(block.max.z - block.min.z < (stand.max.z - stand.min.z) * 0.8, 'the shield and the sword are drawn in');
  // The wind-up lifts the sword well over the head; the strike brings it down, far out in front.
  const windup = bounds(geo, moved('windup'));
  assert.ok(windup.max.y > stand.max.y * 1.15, 'the sword is up over the shoulder');
  const rise = ['up1', 'up2', 'up3'].map((name) => bounds(geo, moved(name)).max.y);
  assert.ok(rise[2] > rise[1] && rise[1] > rise[0], 'it goes up all the way');
  const strike = bounds(geo, moved('strike'));
  assert.ok(strike.max.x > stand.max.x + 0.2, 'the cut lands well out in front');
  assert.ok(strike.max.y < stand.max.y, 'and comes down');
  // The track ends standing again, and is gone round once the blow is under way.
  const track = spec.track;
  assert.ok(track[track.length - 1][0] === spec.wrap && track[track.length - 1][1] === null);
  assert.ok(spec.wrapFrom > BATTLE_STANCES.skeleton.attack && spec.wrapFrom < ENEMY_BLOWS.skeleton.stance, 'holding the sword up is not yet the blow');
  assert.ok(spec.ease > 0);
  assert.deepEqual(Object.keys(stanceWeights(spec, ENEMY_BLOWS.skeleton.stance)), ['strike']);
  assert.deepEqual(Object.keys(stanceWeights(spec, BATTLE_STANCES.skeleton.attack)), ['windup']);
  assert.deepEqual(Object.keys(stanceWeights(spec, BATTLE_STANCES.skeleton.guard)), ['block']);
  // In a fight: its guard is the block, a blow it means the sword held up, and the lunge is the cut.
  const fig = (pose, live) => battleFigures(() => 0, { q: 0, r: 0 }, [{ id: 7, type: 'skeleton', at: { q: 2, r: 0 }, pose }], new Map(), live)[1];
  assert.equal(fig('idle').stance, 0);
  assert.equal(fig('guard').stance, -1);
  assert.equal(fig('attack').stance, 1);
  assert.equal(fig('attack', { lunges: new Map([[7, 0.5]]) }).stance, ENEMY_BLOWS.skeleton.stance);
  assert.equal(WALKERS.skeleton, undefined, 'it has no walk of its own');
});

test('the wolf, the boar and the bear fight in poses: each falls back to guard, gathers itself, and lurches or strikes in a blow that goes round', () => {
  for (const key of ['wolf', 'boar', 'bear']) {
    const spec = STANCES[key];
    const geo = buildModel(key);
    const names = geo.userData.morphs;
    const moved = (name) => geo.morphAttributes.position[names.indexOf(name)];
    const fight = spec.track.map(([, name]) => name).filter(Boolean);
    assert.deepEqual([...names].sort(), [spec.sway, ...fight].sort(), `${key}: the pack has the idle's other pose and the fight's, and only them`);
    for (const name of [spec.sway, ...fight]) {
      assert.equal(moved(name).count, geo.attributes.position.count);
      assert.ok(Math.abs(bounds(geo, moved(name)).min.y) < 0.02, `${key} ${name}: on the ground`);
    }
    const stand = bounds(geo);
    // The idle's other pose is a small one: about as tall, where it stood.
    const sway = bounds(geo, moved(spec.sway));
    assert.ok(Math.abs(sway.max.y - stand.max.y) < 0.03 && Math.abs(sway.max.x - stand.max.x) < 0.03, `${key} sways where it stands`);
    assert.ok(Math.abs(stanceWeights(spec, 0, spec.swaySeconds / 2)[spec.sway] - 1) < 1e-9);
    assert.equal(MODEL_IDLE[key].breath, 0, `${key}: its idle is its own`);
    // The guard: its head drawn back from where it stood, and no taller.
    const block = bounds(geo, moved('block'));
    assert.ok(block.max.x < stand.max.x - 0.04, `${key} falls back`);
    assert.ok(block.max.y <= stand.max.y + 0.005, `${key} does not rise to guard`);
    // The blow reaches out past where it stood.
    const strike = bounds(geo, moved('strike'));
    assert.ok(strike.max.x > stand.max.x + 0.02, `${key}: the blow goes forward`);
    // The track ends standing again, and is gone round once the blow is under way.
    const track = spec.track;
    assert.ok(track[track.length - 1][0] === spec.wrap && track[track.length - 1][1] === null);
    assert.ok(spec.wrapFrom > BATTLE_STANCES[key].attack && spec.wrapFrom < ENEMY_BLOWS[key].stance, `${key}: holding is not yet the blow`);
    assert.ok(spec.ease > 0);
    assert.deepEqual(Object.keys(stanceWeights(spec, ENEMY_BLOWS[key].stance)), ['strike']);
    assert.deepEqual(Object.keys(stanceWeights(spec, BATTLE_STANCES[key].attack)), ['windup']);
    assert.deepEqual(Object.keys(stanceWeights(spec, BATTLE_STANCES[key].guard)), ['block']);
    const fig = (pose, live) => battleFigures(() => 0, { q: 0, r: 0 }, [{ id: 7, type: key, at: { q: 2, r: 0 }, pose }], new Map(), live)[1];
    assert.equal(fig('idle').stance, 0);
    assert.equal(fig('guard').stance, -1);
    assert.equal(fig('attack').stance, 1);
    assert.equal(fig('attack', { lunges: new Map([[7, 0.5]]) }).stance, ENEMY_BLOWS[key].stance);
    assert.equal(WALKERS[key], undefined, `${key} has no walk of its own`);
  }
  const height = (key, name) => {
    const geo = buildModel(key);
    return bounds(geo, name ? geo.morphAttributes.position[geo.userData.morphs.indexOf(name)] : null).max.y;
  };
  // The wolf and the boar gather themselves low; the bear rears up, a good deal taller than it stands, rising pose by pose.
  for (const key of ['wolf', 'boar']) assert.ok(height(key, 'windup') < height(key), `${key} gathers itself low`);
  assert.ok(height('bear', 'windup') > height('bear') * 1.6, 'the bear stands up');
  const rise = ['up1', 'up2', 'up3', 'windup'].map((name) => height('bear', name));
  for (let i = 1; i < rise.length; i++) assert.ok(rise[i] > rise[i - 1], 'it rises all the way');
  assert.ok(height('bear', 'strike') < height('bear') * 1.3, 'and comes down to strike');
  // Its paw is raised on its left (−z: the side a fight is seen from), and its head is turned that way on its guard.
  const bear = buildModel('bear');
  const pose = (name) => bounds(bear, bear.morphAttributes.position[bear.userData.morphs.indexOf(name)]);
  assert.ok(pose('windup').min.z < bounds(bear).min.z - 0.03, 'the raised paw is out on its left');
  assert.ok(pose('block').min.z < bounds(bear).min.z - 0.02, 'the head is turned to its left');
  // A wolf that circles has no stance for it: the figure is still moved round its loop.
  const wolf = (pose) => battleFigures(() => 0, { q: 0, r: 0 }, [{ id: 7, type: 'wolf', at: { q: 2, r: 0 }, pose }], new Map(), { t: 2, motion: true })[1];
  assert.equal(wolf('circle').stance, 0);
  assert.ok(wolf('circle').turn !== wolf('idle').turn, 'it turns as it goes round');
  // A boar gathering itself to charge holds the same pose as before any blow.
  assert.equal(BATTLE_STANCES.boar.windUp, 1);
});

test('a model with a walk takes the two poses either side of where it is in it, and sways the less the more it walks', () => {
  const spec = STANCES.hound;
  const [p0, p1] = spec.walk.poses;
  const last = spec.walk.poses[spec.walk.poses.length - 1];
  const n = spec.walk.poses.length;
  assert.deepEqual(stanceWeights(spec, 0, 0, { phase: 0, amount: 1 }), { [p0]: 1 });
  assert.deepEqual(stanceWeights(spec, 0, 0, { phase: 0, amount: 0 }), {}, 'not walking: as it stands');
  assert.deepEqual(stanceWeights(spec, 0, 0, null), {});
  const half = stanceWeights(spec, 0, 0, { phase: 0.5 / n, amount: 1 });
  assert.ok(Math.abs(half[p0] - 0.5) < 1e-9 && Math.abs(half[p1] - 0.5) < 1e-9 && Object.keys(half).length === 2);
  const round = stanceWeights(spec, 0, 0, { phase: 1 - 0.25 / n, amount: 1 });
  assert.ok(Math.abs(round[last] - 0.25) < 1e-9 && Math.abs(round[p0] - 0.75) < 1e-9, 'the last pose leads back into the first');
  assert.deepEqual(stanceWeights(spec, 0, 0, { phase: 3, amount: 1 }), { [p0]: 1 }, 'round and round');
  assert.deepEqual(stanceWeights(spec, 0, 0, { phase: -1 / n, amount: 1 }), { [last]: 1 });
  // Setting off: part of the walk, and that much less of the sway; the poses never add up to more than one.
  const t = spec.swaySeconds / 2;
  const some = stanceWeights(spec, 0, t, { phase: 0, amount: 0.4 });
  assert.ok(Math.abs(some[p0] - 0.4) < 1e-9 && Math.abs(some[spec.sway] - 0.6) < 1e-9);
  assert.equal(stanceWeights(spec, 0, t, { phase: 0, amount: 1 })[spec.sway], undefined);
  for (let ph = 0; ph < 1; ph += 0.03) assert.ok(Object.values(stanceWeights(spec, 0, t, { phase: ph, amount: 0.7 })).reduce((a, b) => a + b, 0) <= 1 + 1e-9);
  // A model without a walk is not moved by one.
  assert.deepEqual(stanceWeights(STANCES.stairWarden, 0, 0, { phase: 0.3, amount: 1 }), {});
  // Every enemy that walks across the map has a walk to do it with.
  for (const key of Object.keys(WALKERS)) assert.ok(STANCES[key]?.walk, `${key} has a walk`);
});

test('an enemy that walks crosses from hex to hex: it sets off, keeps going when its next step comes, and stops', () => {
  const walks = createEnemyWalks();
  const pace = 400;
  const hound = (q) => [{ id: 9, type: 'hound', position: { q, r: 0 } }];
  let now = 1000;
  assert.equal(walks.sample(hound(0), now, { pace }).size, 0, 'first seen: it stands where it is');
  assert.equal(walks.sample([{ id: 3, type: 'wolf', position: { q: 5, r: 5 } }, ...hound(0)], now += 16, { pace }).size, 0);
  // It moves a hex: it leaves the old one and nears the new one, never going back, its legs going round.
  let before = -1;
  let seen = null;
  for (let i = 0; i < 12; i++) {
    const m = walks.sample(hound(1), now += 16, { pace }).get(9);
    assert.deepEqual([m.from, m.to], [{ q: 0, r: 0 }, { q: 1, r: 0 }]);
    assert.ok(m.k > before && m.k < 1 && m.amount > 0 && m.amount <= 1 && m.phase >= 0 && m.phase < 1);
    before = m.k;
    seen = m;
  }
  assert.ok(seen.amount > 0.7, 'by now it is walking at its pace');
  // Its next step comes while it still walks: it goes on to the second hex without stopping.
  let onSecond = null;
  for (let i = 0; i < 40 && !onSecond; i++) {
    const m = walks.sample(hound(2), now += 16, { pace }).get(9);
    if (m.to.q === 2) onSecond = m;
    else assert.ok(m.amount > 0.7, 'it does not slow for a hex it is passing through');
  }
  assert.deepEqual(onSecond.from, { q: 1, r: 0 });
  assert.ok(onSecond.amount > 0.7);
  // It arrives within about the pace of two hexes and a little, slowing; then the walk leaves its legs, and it stands.
  let arrived = null;
  let stood = null;
  const start = now;
  for (let i = 0; i < 120 && stood === null; i++) {
    const m = walks.sample(hound(2), now += 16, { pace }).get(9);
    if (m && m.from.q === 2 && arrived === null) { arrived = now; assert.equal(m.k, 0); assert.ok(m.amount < 0.8 && m.amount > 0, 'slowed'); }
    if (!m) stood = now;
  }
  assert.ok(arrived !== null && arrived - start < pace * 1.6, `it arrives (${arrived - start} ms)`);
  assert.ok(stood > arrived && stood - arrived < 700, 'and comes to rest');
  // A jump of more than a hex, or reduced motion, is not walked; an enemy out of sight is forgotten.
  assert.equal(walks.sample(hound(5), now += 16, { pace }).size, 0);
  assert.equal(walks.sample(hound(6), now += 16, { pace, motion: false }).size, 0);
  assert.equal(walks.sample(hound(6), now += 16, { pace }).size, 0);
  walks.sample([], now += 16, { pace });
  assert.equal(walks.sample(hound(7), now += 16, { pace }).size, 0, 'seen again elsewhere: it stands there');
  // A wolf's model has no walk: it is never given one.
  const wolf = createEnemyWalks();
  wolf.sample([{ id: 1, type: 'wolf', position: { q: 0, r: 0 } }], 0, { pace });
  assert.equal(wolf.sample([{ id: 1, type: 'wolf', position: { q: 1, r: 0 } }], 16, { pace }).size, 0);
});

test('on the map a walking enemy is drawn between its two hexes, facing the way it goes, with its walk', () => {
  const motion = { from: { q: 0, r: 2 }, to: { q: 1, r: 2 }, k: 0.25, phase: 0.4, amount: 0.9 };
  const at = (enemy) => mapFigures(frameAt(40, { enemies: [enemy] })).figures.find((f) => f.key === 'hound');
  const still = at({ id: 9, position: { q: 1, r: 2 }, type: 'hound', intent: 'approach' });
  const going = at({ id: 9, position: { q: 1, r: 2 }, type: 'hound', intent: 'approach', motion });
  const a = hexWorld(motion.from);
  const b = hexWorld(motion.to);
  assert.ok(Math.abs(going.x - (a.x + (b.x - a.x) * 0.25)) < 1e-9 && Math.abs(going.z - a.z) < 1e-9);
  assert.equal(going.turn, facingTurn(b.x - a.x, b.z - a.z), 'it faces the way it walks, not the player');
  assert.deepEqual(going.walk, { phase: 0.4, amount: 0.9 });
  assert.equal(still.walk, undefined);
  assert.ok(Math.abs(still.x - b.x) < 1e-9);
  // Settling on its hex (from and to the same): it faces as it would standing.
  const settling = at({ id: 9, position: { q: 1, r: 2 }, type: 'hound', intent: 'approach', motion: { ...motion, from: motion.to, k: 0, amount: 0.2 } });
  assert.equal(settling.turn, still.turn);
  assert.equal(settling.walk.amount, 0.2);
});

test('a stance is a place on a model\'s track: it takes the two poses either side, and sways as it stands', () => {
  const spec = STANCES.stairWarden;
  assert.deepEqual(stanceWeights(spec, 0), {}, 'standing: the model as built');
  assert.deepEqual(stanceWeights(spec, -1), { block: 1 });
  assert.deepEqual(stanceWeights(spec, -0.5), { block: 0.5 });
  assert.deepEqual(stanceWeights(spec, 1), { windup: 1 });
  assert.deepEqual(stanceWeights(spec, 2), { strike: 1 });
  assert.deepEqual(stanceWeights(spec, 5), {}, 'no further than the end: standing again');
  assert.deepEqual(stanceWeights(spec, -5), { block: 1 });
  const at = (name) => spec.track.find((p) => p[1] === name)[0];
  const half = stanceWeights(spec, (at('up1') + at('up2')) / 2);
  assert.ok(Math.abs(half.up1 - 0.5) < 1e-9 && Math.abs(half.up2 - 0.5) < 1e-9 && Object.keys(half).length === 2, 'between the two poses on the way up');
  const low = stanceWeights(spec, at('up1') / 2);
  assert.ok(Math.abs(low.up1 - 0.5) < 1e-9 && Object.keys(low).length === 1, 'half way from standing to the first');
  // Every place on the track adds up to at most one pose.
  for (let x = -1; x <= 1; x += 0.05) assert.ok(Object.values(stanceWeights(spec, x)).reduce((a, b) => a + b, 0) <= 1 + 1e-9);
  // The sway: none with nothing allowed to move, all of it half way round, back again at the end.
  assert.equal(stanceWeights(spec, 0, 0)[spec.sway], undefined);
  assert.ok(Math.abs(stanceWeights(spec, 0, spec.swaySeconds / 2)[spec.sway] - 1) < 1e-9);
  assert.ok(stanceWeights(spec, 0, spec.swaySeconds)[spec.sway] < 1e-9);
  assert.ok(stanceWeights(spec, -1, 1).block === 1 && stanceWeights(spec, -1, 1)[spec.sway] > 0, 'in any stance');
});

test('in a battle the Stair-warden takes its own stances: the model steps and leans, so the figure is not moved for them', () => {
  const at = { q: 2, r: 0 };
  const stand = (type, pose, live) => battleFigures(() => 0, { q: 0, r: 0 }, [{ id: 7, type, at, pose }], new Map(), live)[1];
  const idle = stand('stairWarden', 'idle');
  assert.equal(idle.stance, 0);
  const guard = stand('stairWarden', 'guard');
  assert.equal(guard.stance, -1);
  assert.ok(guard.x === idle.x && guard.z === idle.z && guard.sy === 1 && guard.lean === 0, 'not also set back and squashed');
  assert.ok(guard.tint[2] > guard.tint[0], 'still cold');
  for (const pose of ['attack', 'heavy', 'windUp']) {
    const f = stand('stairWarden', pose, { t: 3, motion: true });
    assert.equal(f.stance, 1, pose);
    assert.ok(f.x === idle.x && f.z === idle.z && f.lean === 0 && f.turn === idle.turn && f.sy >= 1, `${pose}: where it stands`);
  }
  assert.ok(stand('stairWarden', 'heavy').sy > 1, 'a heavy blow still swells');
  // A pose it has no stance for is the usual one, and another enemy has no stance at all.
  const asleep = stand('stairWarden', 'asleep');
  assert.ok(asleep.stance === 0 && asleep.sy < 1);
  assert.equal(stand('crows', 'guard').stance, undefined);
  assert.ok(stand('crows', 'guard').x > stand('crows', 'idle').x, 'a flock on its guard is still set back');
  for (const key of Object.keys(BATTLE_STANCES)) assert.ok(STANCES[key], `${key} has poses`);
  // The Thorn-keeper too: behind its shield when it knits itself closed, its spear levelled when it means to strike.
  assert.equal(stand('thornKeeper', 'idle').stance, 0);
  assert.equal(stand('thornKeeper', 'guard').stance, -1);
  for (const pose of ['attack', 'heavy']) {
    const f = stand('thornKeeper', pose, { t: 3, motion: true });
    assert.ok(f.stance === 1 && f.x === stand('thornKeeper', 'idle').x && f.lean === 0, `${pose}: the model aims, the figure stays where it stands`);
  }
  for (const key of Object.keys(BATTLE_STANCES)) for (const place of Object.values(BATTLE_STANCES[key])) assert.ok(STANCES[key].track.some(([at]) => at === place), `${key}: a pose at ${place}`);
});

test('the Iron-keeper is baked in several poses: down behind its planted shield, its hammer lifted, and a blow that goes round', () => {
  const spec = STANCES.ironKeeper;
  const geo = buildModel('ironKeeper');
  const names = geo.userData.morphs;
  const wanted = [spec.sway, ...spec.track.map(([, name]) => name).filter(Boolean)];
  for (const name of wanted) assert.ok(names.includes(name), `the pack has the pose ${name}`);
  const moved = (name) => geo.morphAttributes.position[names.indexOf(name)];
  for (const name of wanted) assert.ok(Math.abs(bounds(geo, moved(name)).min.y) < 0.02, `${name} keeps its feet (and its shield) on the ground`);
  const stand = bounds(geo);
  assert.ok(bounds(geo, moved('block')).max.y < stand.max.y - 0.08, 'guarding, it is down behind the shield');
  assert.ok(bounds(geo, moved('windup')).max.y > stand.max.y + 0.2, 'the hammer is lifted over the head');
  const strike = bounds(geo, moved('strike'));
  assert.ok(strike.max.x > stand.max.x + 0.3, 'the blow lands well out in front');
  assert.ok(strike.max.y < stand.max.y + 0.02, 'and has come down');
  // The track ends standing again, and is gone round once the blow is under way.
  const track = spec.track;
  assert.ok(track[track.length - 1][0] === spec.wrap && track[track.length - 1][1] === null);
  assert.ok(spec.wrapFrom > BATTLE_STANCES.ironKeeper.attack && spec.wrapFrom < ENEMY_BLOWS.ironKeeper.stance, 'holding the hammer up is not yet the blow');
  assert.deepEqual(Object.keys(stanceWeights(spec, ENEMY_BLOWS.ironKeeper.stance)), ['strike']);
  assert.deepEqual(Object.keys(stanceWeights(spec, BATTLE_STANCES.ironKeeper.attack)), ['windup']);
  assert.deepEqual(Object.keys(stanceWeights(spec, BATTLE_STANCES.ironKeeper.counter)), ['block']);
  // In a fight: its parry is the block, a blow it means the hammer lifted, and the lunge is the strike.
  const at = { q: 2, r: 0 };
  const fig = (type, pose, live) => battleFigures(() => 0, { q: 0, r: 0 }, [{ id: 7, type, at, pose }], new Map(), live)[1];
  assert.equal(fig('ironKeeper', 'idle').stance, 0);
  assert.equal(fig('ironKeeper', 'counter').stance, -1);
  assert.equal(fig('ironKeeper', 'attack').stance, 1);
  const lunges = new Map([[7, 0.5]]);
  const blow = fig('ironKeeper', 'attack', { lunges });
  assert.equal(blow.stance, ENEMY_BLOWS.ironKeeper.stance);
  const idle = fig('ironKeeper', 'idle');
  const wolf = fig('wolf', 'attack', { lunges }).x - fig('wolf', 'attack').x;
  assert.ok(blow.x < idle.x && idle.x - blow.x < Math.abs(wolf), 'it goes forward, less far than another enemy: the model steps into the blow itself');
  assert.equal(fig('ironKeeper', 'counter', { lunges }).stance, ENEMY_BLOWS.ironKeeper.stance, 'the blow comes before the stance its next step asks for');
  assert.equal(fig('ironKeeper', 'idle', { lunges, falls: new Map([[7, 0.5]]) }).stance, 0, 'falling, it does not strike');
  assert.equal(fig('thornKeeper', 'attack', { lunges }).stance, 1, 'a model without a blow keeps its stance as it lunges');
  for (const key of Object.keys(ENEMY_BLOWS)) assert.ok(STANCES[key].wrap && STANCES[key].track.some(([place]) => place === ENEMY_BLOWS[key].stance), `${key} has a blow that goes round`);
});

test('battle scenes sample surrounding world terrain and stage nearby 3D landmarks with valid clearings', () => {
  const ground = { terrain: 'grassland', elevation: 0.45 };
  const origin = { q: 10, r: -4 };
  const worldTileAt = (w) => (w.q === 12 && w.r === -6 ? { terrain: 'hills', elevation: 0.72 } : { terrain: 'forest', elevation: 0.5 });
  const tileAt = battleTileAt(ground, origin, worldTileAt, () => true);
  assert.equal(tileAt({ q: 0, r: 0 }).terrain, 'grassland', 'fighting clearing stays on encounter ground');
  assert.equal(tileAt({ q: 2, r: -2 }).terrain, 'hills', 'surrounding hexes sample real world terrain');
  assert.equal(tileAt({ q: 1, r: -3 }).terrain, 'forest', 'a wood behind the fighters is the world\'s own');
  assert.equal(tileAt({ q: -2, r: 2 }).terrain, 'grassland', 'no wood stands between the camera and the fighters');

  const tiles = lineupTiles(3);
  const bare = (h) => Math.abs(h.r) <= 1 && h.q >= -1 && h.q <= 4;
  const poiAt = (w) => {
    if (w.q === origin.q && w.r === origin.r) return site('shrine', w.q, w.r);
    if (w.q === origin.q + 1 && w.r === origin.r - 2) return site('camp', w.q, w.r);
    return null;
  };
  const { figures, clearings } = battleBackdropFigures(tiles, () => 0.3, { origin, poiAt, bare });
  assert.ok(figures.some((f) => f.key === 'shrine'), 'encounter-hex site is staged behind the wedge');
  assert.ok(figures.some((f) => f.key === 'camp'), 'nearby site outside the clearing is placed in the background');
  for (const c of clearings) {
    assert.ok(c.at && Number.isFinite(c.at.q) && Number.isFinite(c.at.r), 'clearing has hex coordinate');
    assert.ok(Number.isFinite(c.x) && Number.isFinite(c.z) && c.radius > 0, 'clearing has world point and radius');
  }
});
