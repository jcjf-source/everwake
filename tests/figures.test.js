import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMY_TYPES, ENEMY_TYPE_IDS, KEEPER_IDS } from '../src/data/enemies.js';
import { POI_TYPE_IDS } from '../src/data/pois.js';
import { FOG } from '../src/world/mapMemory.js';
import { BASE_HEX_SIZE } from '../src/render/camera.js';
import { createTiltView, project } from '../src/render/tiltView.js';
import { readFileSync } from 'node:fs';
import { MODEL_KEYS, buildModel, MODEL_SCALE, SOFT, LEGS } from '../src/render/figureModels.js';
import { parseGlb } from '../src/render/glbLoader.js';
import {
  mapFigures, battleFigures, nodeModel, NODE_OFFSET, poseAt, BATTLE_POSES, siteModel, siteAnchor, siteWorld, hexWorld, facingTurn, modelsAt, SITE_OFFSET, ENEMY_MODEL_TOP,
  BATTLE_REST, sanctuaryPieces, SANCTUARY_RING,
  IN_REACH, SIGHTED,
} from '../src/render/figurePlace.js';

const W = 900;
const H = 600;
/** A tilted view at hex size `size`, the ground everywhere 9 high. */
const viewAt = (size, heightAt = () => 9) => createTiltView({ x: 0, y: 0, zoom: size / BASE_HEX_SIZE }, W, H, heightAt);
const site = (type, q, r, extra = {}) => ({ at: { q, r }, poi: { type, q, r }, left: 1, ...extra });

test('every enemy type and every kind of site has a model', () => {
  for (const id of ENEMY_TYPE_IDS) assert.ok(MODEL_KEYS.includes(id), id);
  for (const type of POI_TYPE_IDS) {
    for (const left of [0, 1]) assert.ok(MODEL_KEYS.includes(siteModel(site(type, 0, 0, { left })).key), `${type} left ${left}`);
  }
  assert.ok(MODEL_KEYS.includes('player') && MODEL_KEYS.includes('sanctuary'));
});

test('every model stands on the ground and fits within its hex', () => {
  const creatures = new Set(['player', ...ENEMY_TYPE_IDS]);
  for (const key of MODEL_KEYS) {
    const geo = buildModel(key);
    for (const name of ['position', 'normal', 'color', 'aGlow']) assert.ok(geo.attributes[name], `${key} ${name}`);
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox;
    const k = MODEL_SCALE[key] ?? 1;
    // A site may be sunk into its slab (a cave's mound); a creature stands on the ground.
    assert.ok(min.y > (creatures.has(key) ? -0.02 : -0.2), `${key} goes below the ground (${min.y})`);
    // (A guardian stands far taller than anything else, and so do the posts of its stair, the waystone monolith and the sanctuary.)
    // (A great ruin's and the sanctuary's ring pieces stand over seven hexes, placed apart: figurePlace.js.)
    const great = (key.startsWith('ruins') && key !== 'ruins') || (key.startsWith('sanctuary') && key !== 'sanctuary');
    // (A keeper of the stair's seals stands taller than a beast too.)
    assert.ok(max.y * k < (ENEMY_TYPES[key]?.guardian || ENEMY_TYPES[key]?.keeper || key.startsWith('pass') || key === 'waystone' || key === 'sanctuary' || great ? 1.9 : 1.3), `${key} is too tall (${max.y * k})`);
    // A creature stands in the middle of its hex (inner radius 0.87); a site's model, set back in it, must leave the middle clear.
    const reach = Math.max(-min.x, max.x, -min.z, max.z) * k;
    // (The sanctuary, waystone array and pass fill their hex; the sanctuary and waystone leave the middle clear for the player.)
    const limit = key === 'sanctuary' || key === 'waystone' || key.startsWith('pass') ? 0.9 : creatures.has(key) ? 0.87 : great ? 0.6 : 0.5;
    assert.ok(reach < limit, `${key} reaches ${reach.toFixed(2)} from its foot`);
  }
});

test('each enemy\'s health bar height matches its model', () => {
  for (const id of ENEMY_TYPE_IDS) {
    const geo = buildModel(id);
    geo.computeBoundingBox();
    const top = geo.boundingBox.max.y * (MODEL_SCALE[id] ?? 1);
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

test('the map frame becomes figures: sites at the back of their hex with a clearing, enemies, the player', () => {
  const { figures, clearings } = mapFigures(frameAt(40));
  const by = (key) => figures.filter((f) => f.key === key);
  const [ruin] = by('ruins');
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
  const ruinOf = (frame) => mapFigures(frame).figures.find((f) => f.key === 'ruins');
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
  const ruins = figures.filter((f) => f.key === 'ruins');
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
  assert.ok(figures.find((f) => f.key === 'ruins').veil > 0);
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
  const stand = (pose, live) => battleFigures(() => 0, { q: 0, r: 0 }, [{ id: 7, type: 'boar', at, pose }], new Map(), live)[1];
  const idle = stand('idle');
  // About to strike: nearer you, out of the line and tipped forward; a heavy blow more so, larger and reddened.
  const attack = stand('attack');
  const heavy = stand('heavy');
  assert.ok(attack.x < idle.x && attack.z > idle.z && attack.lean > 0);
  assert.ok(heavy.x < attack.x && heavy.lean > attack.lean && heavy.sy > 1 && heavy.tint[0] > heavy.tint[2]);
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
  const glb = parseGlb(readFileSync(new URL('../assets/models/everwake-figures.glb', import.meta.url)));
  for (const key of MODEL_KEYS) assert.ok(glb.has(key), `GLB contains ${key}`);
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
  const { role } = parseGlb(readFileSync(new URL('../assets/models/everwake-figures.glb', import.meta.url))).get('player');
  let hem = 0; let hood = 0; let low = 0; let band = 0; let lantern = 0;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const h = soft.getX(i); const k = soft.getY(i);
    assert.ok(h >= 0 && h <= 1 && k >= 0 && k <= 1);
    if (h > 0) { hem++; assert.ok(y < SOFT.waist, 'the skirt is below the waist'); assert.equal(soft.getZ(i), 0, 'the lantern is not cloth'); }
    if (k > 0) { hood++; assert.ok(y > SOFT.collar, 'the hood is above the collar'); assert.equal(h, 0); }
    if (h > 0.8) low++;
    if (soft.getZ(i) > 0) { lantern++; assert.equal(h + k, 0); }
    if (h > 0 && role[i] === 5) band++;
    // What is not cloth holds still below the collar: the legs, the pack, the staff, the hands.
    if (role[i] === 0 && y < SOFT.collar) assert.equal(h + k, 0, 'not cloth');
    // And the staff's head, beside the hood.
    if (pos.getZ(i) > 0.12) assert.equal(k, 0, 'the staff holds still');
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

test("the wanderer's legs: both are marked to walk, below the hips, and nothing else is", () => {
  const geo = buildModel('player:moss:amber');
  const pos = geo.attributes.position;
  const soft = geo.attributes.aSoft;
  const { role } = parseGlb(readFileSync(new URL('../assets/models/everwake-figures.glb', import.meta.url))).get('player');
  let left = 0; let right = 0; let whole = 0; let boots = 0;
  for (let i = 0; i < pos.count; i++) {
    const w = soft.getZ(i);
    if (w >= 0) continue;
    const y = pos.getY(i); const z = pos.getZ(i);
    assert.ok(w >= -1 && role[i] === 0, 'a leg is neither cloth nor lantern');
    assert.equal(soft.getX(i) + soft.getY(i), 0, 'nor hem nor hood');
    assert.ok(y < LEGS.hip.y, 'below the hips');
    assert.ok(z > LEGS.outer[0] && z < LEGS.outer[1], 'between the lantern hand and the staff');
    if (z > LEGS.mid) right++; else left++;
    if (w === -1) whole++;
    if (y < LEGS.foot[0]) boots++;
  }
  assert.ok(left > 300 && right > 300, `both legs (${left}, ${right})`);
  assert.ok(whole > 0.9 * (left + right), 'nearly all of it is wholly leg');
  assert.ok(boots > 100, 'down to the boots');
  assert.ok(LEGS.hip.y > LEGS.knee.y && LEGS.knee.y > LEGS.ankle.y && LEGS.ankle.y > 0, 'hip over knee over ankle');
});
