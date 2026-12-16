import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildModel, CARVED_KEYS, INTERIOR_MODEL_KEYS, MODEL_SCALE } from '../src/render/figureModels.js';
import { carvedRuinStone } from '../src/render/carvedRuinStone.js';
import { COURSE_KEYS, POST_KEYS, STONE_PARTS, STONE_ROOMS, STONE_SETS, TINT_MAX, TINT_MIN, courseKey, luma, postKey, stoneTint, warmth } from '../src/render/ruinStone.js';
import { ruinArenaFigures } from '../src/render/interiorRuins.js';
import { RUIN_SETS } from '../src/render/ruinSets.js';

/** The stone a ruin is built of inside: its colours (render/ruinStone.js) and its carvings (render/carvedRuinStone.js). */

/** The box each stood in before it was carved: [[x0, y0, z0], [x1, y1, z1]]. A carved one keeps to it (walls are placed and scaled by them). */
const WAS = {
  ruinCourse: [[-0.51, -0.02, -0.125], [0.51, 0.26, 0.125]], ruinCourseB: [[-0.51, -0.02, -0.125], [0.51, 0.226, 0.125]], ruinCourseC: [[-0.51, -0.02, -0.125], [0.51, 0.229, 0.125]],
  ruinPost: [[-0.165, -0.01, -0.19], [0.165, 0.368, 0.19]], ruinSill: [[-0.447, -0.033, -0.184], [0.448, 0.025, 0.184]],
  ruinPier: [[-0.46, -0.029, -0.46], [0.789, 0.505, 0.46]], brokenColumn: [[-0.33, -0.01, -0.29], [0.351, 0.337, 0.325]],
};
/** The new carvings stand in the box of the plain piece they are a kind of. */
const LIKE = { ruinCourseMoss: 'ruinCourse', ruinCourseIvy: 'ruinCourse', ruinCourseSoot: 'ruinCourse', ruinCoursePlaster: 'ruinCourse', ruinCourseBand: 'ruinCourse', ruinCourseDressed: 'ruinCourse', ruinPostMoss: 'ruinPost', ruinPostDoor: 'ruinPost' };
const KEYS = [...Object.keys(WAS), ...Object.keys(LIKE)];
const built = Object.fromEntries(KEYS.map((key) => [key, buildModel(key)]));

const dice = (n, salt) => { const v = Math.sin(n * 91.7 + salt * 13.3) * 43758.5453; return v - Math.floor(v); };
/** Every tint the rules give for a part of a set: over the rooms, the places and the dice. */
const tintsOf = (set, part) => STONE_ROOMS.flatMap((room) => [false, true].flatMap((outer) => [false, true].flatMap((door) => [0, 0.25, 0.5, 0.75, 1].flatMap((wear) => [0, 0.5, 1].map((hue) => stoneTint({ set, part, room, outer, door, wear, hue }))))));
const mean = (tints) => [0, 1, 2].map((i) => tints.reduce((s, t) => s + t[i], 0) / tints.length);

test('the two sets of stone are told apart at a glance: ashlar darker and cooler, cloister paler and warmer', () => {
  // The measure: a part's tint averaged over every room, place and throw. Brightness (the luma of linear light) and
  // warmth (red over blue). Cloister is at least 30% brighter and 25% warmer than ashlar, part for part; and in the
  // same room with the same dice at least 20% brighter and 25% warmer, whatever the room.
  for (const part of STONE_PARTS) {
    const a = mean(tintsOf('ashlar', part));
    const c = mean(tintsOf('cloister', part));
    // (The gate is pale with the day in both: there the sets are nearer.)
    assert.ok(luma(c) / luma(a) > (part === 'gate' ? 1.2 : 1.3), `${part}: cloister is ${(luma(c) / luma(a)).toFixed(2)} as bright as ashlar`);
    assert.ok(warmth(c) / warmth(a) > (part === 'gate' ? 1.15 : 1.25), `${part}: cloister is ${(warmth(c) / warmth(a)).toFixed(2)} as warm as ashlar`);
    assert.ok(a[1] > a[0], `${part}: ashlar is green-grey`);
    assert.ok(c[0] > c[1] && c[1] > c[2], `${part}: cloister is cream`);
  }
  for (const room of STONE_ROOMS) {
    for (const part of ['course', 'tall', 'post']) {
      const a = stoneTint({ set: 'ashlar', part, room, wear: 0.4, hue: 0.6 });
      const c = stoneTint({ set: 'cloister', part, room, wear: 0.4, hue: 0.6 });
      assert.ok(luma(c) / luma(a) > 1.2 && warmth(c) / warmth(a) > 1.25, `${part} in a ${room}`);
    }
  }
});

test('within a set the parts differ: posts and pillars paler than the wall, a doorway and the gate the palest', () => {
  for (const set of STONE_SETS) {
    const of = (part, more) => luma(stoneTint({ set, part, ...more }));
    assert.ok(of('post') > of('course') * 1.08, `${set}: a post stands out of its wall`);
    assert.ok(of('pillar') > of('tall') * 1.08, `${set}: a pillar stands out of the wall behind it`);
    assert.ok(of('arch') > of('tall') * 1.2, `${set}: a doorway is found by its colour`);
    assert.ok(of('gate') > of('arch'), `${set}: and the gate above all`);
    assert.ok(of('rubble') < of('course'), `${set}: what has fallen is duller`);
    assert.ok(of('course', { door: true }) > of('course') * 1.05, `${set}: dressed stone by a door`);
    assert.ok(of('course', { outer: true }) < of('course', { outer: false }) * 0.95, `${set}: an outer wall is damp and dark`);
    const all = STONE_PARTS.map((part) => stoneTint({ set, part }).map((v) => v.toFixed(3)).join());
    assert.ok(new Set(all).size >= STONE_PARTS.length - 1, `${set}: each part has its own stone`);
  }
});

test('rooms and lengths of wall differ: soot, damp, plaster, weather', () => {
  for (const set of STONE_SETS) {
    const of = (room, more) => stoneTint({ set, part: 'course', room, ...more });
    assert.ok(luma(of('chapel')) > luma(of('guardroom')) * 1.25, `${set}: a chapel is paler than a guardroom`);
    assert.ok(warmth(of('crypt')) < warmth(of('store')) * 0.75, `${set}: a crypt is colder than a store`);
    assert.ok(luma(of('passage')) < luma(of('hall')) * 0.85, `${set}: a passage is dark`);
    assert.ok(luma(of('hall', { wear: 1 })) / luma(of('hall', { wear: 0 })) > 1.3, `${set}: one run of wall is weathered, the next clean`);
    assert.ok(warmth(of('hall', { hue: 0 })) / warmth(of('hall', { hue: 1 })) > 1.2, `${set}: one length leans to rust, the next to green`);
    assert.equal(new Set(STONE_ROOMS.map((room) => of(room).map((v) => v.toFixed(3)).join())).size, STONE_ROOMS.length);
  }
});

test('no tint is black or blown out, and the same asking gives the same tint', () => {
  for (const set of STONE_SETS) {
    for (const part of STONE_PARTS) {
      for (const heart of [false, true]) {
        for (const room of STONE_ROOMS) {
          for (const [outer, door, wear, hue] of [[true, false, 0, 0], [false, true, 1, 1], [true, true, 1, 0], [false, false, 0, 1]]) {
            const ask = { set, part, room, outer, door, heart, wear, hue };
            const t = stoneTint(ask);
            assert.equal(t.length, 3);
            for (const v of t) assert.ok(Number.isFinite(v) && v >= TINT_MIN && v <= TINT_MAX, `${set} ${part} ${room}: ${t}`);
            assert.ok(luma(t) >= TINT_MIN && luma(t) <= TINT_MAX, `${set} ${part} ${room}: ${luma(t).toFixed(2)}`);
            assert.deepEqual(stoneTint(ask), t);
          }
        }
      }
    }
  }
  // Something the rules do not know is still stone.
  assert.equal(stoneTint({ set: 'granite', part: 'lintel', room: 'attic' }).length, 3);
});

test('which carving stands where: by the set, the room and the dice, the same every time', () => {
  const count = (ask) => { const n = {}; for (let i = 0; i < 400; i++) { const k = courseKey({ ...ask, roll: dice(i, 1), byRun: dice(i, 2) }); n[k] = (n[k] ?? 0) + 1; } return n; };
  for (const set of STONE_SETS) {
    const green = set === 'ashlar' ? 'ruinCourseMoss' : 'ruinCourseIvy';
    const other = set === 'ashlar' ? 'ruinCourseIvy' : 'ruinCourseMoss';
    for (const room of STONE_ROOMS) {
      const n = count({ set, room });
      for (const key of Object.keys(n)) assert.ok(COURSE_KEYS.includes(key), key);
      assert.ok(Object.keys(n).length >= 2, `${set} ${room}: a ring of wall is not all one carving`);
      assert.equal(n[other], undefined, `${set}: moss is ashlar's, ivy the cloister's`);
      assert.deepEqual(count({ set, room }), n);
    }
    assert.ok(count({ set, room: 'court' })[green] > 200, `${set}: the court, open to the sky, is green`);
    assert.ok(count({ set, room: 'chapel' }).ruinCoursePlaster > 180, `${set}: a chapel keeps its plaster`);
    assert.ok(count({ set, room: 'guardroom' }).ruinCourseSoot > 180, `${set}: a guardroom is sooted`);
    assert.ok(count({ set, room: 'hall', heart: true }).ruinCourseBand > 180, `${set}: a band of red stone round the heart`);
    assert.equal(courseKey({ set, room: 'crypt', door: true, roll: 0.3 }), 'ruinCourseDressed');
    assert.equal(postKey({ set, door: true, roll: 0.9 }), 'ruinPostDoor');
    for (let i = 0; i < 50; i++) assert.ok(POST_KEYS.includes(postKey({ set, roll: dice(i, 3) })));
  }
  const mossed = (set) => Array.from({ length: 200 }, (_, i) => postKey({ set, roll: dice(i, 4) })).filter((k) => k === 'ruinPostMoss').length;
  assert.ok(mossed('ashlar') > mossed('cloister') * 1.5, 'ashlar is the mossier');
});

test('every carving of the stone builds, with what the figure shader draws, and is cheap', () => {
  const kit = { part: (g, c, glow = 0) => [g, c, false, glow], C: () => ({ r: 1, g: 1, b: 1 }) };
  const carved = carvedRuinStone({ ...kit, box: () => null, cyl: () => null, ico: () => null, octa: () => null, cone: () => null, torus: () => null });
  assert.deepEqual(Object.keys(carved).sort(), [...KEYS].sort());
  for (const key of [...COURSE_KEYS, ...POST_KEYS]) assert.ok(KEYS.includes(key), key);
  for (const key of KEYS) {
    assert.ok(CARVED_KEYS.includes(key) && INTERIOR_MODEL_KEYS.includes(key), `${key} is carved, and drawn inside`);
    const geo = built[key];
    for (const name of ['position', 'normal', 'color', 'aGlow']) assert.ok(geo.getAttribute(name), `${key} has ${name}`);
    const count = geo.getAttribute('position').count;
    for (const name of ['normal', 'color', 'aGlow']) assert.equal(geo.getAttribute(name).count, count);
    assert.ok(count / 3 >= 40 && count / 3 <= 600, `${key} has ${count / 3} triangles`);
    for (const v of geo.getAttribute('position').array) assert.ok(Number.isFinite(v));
    for (const v of geo.getAttribute('aGlow').array) assert.equal(v, 0, `${key} gives no light of its own`);
    assert.deepEqual([...buildModel(key).getAttribute('position').array.slice(0, 60)], [...geo.getAttribute('position').array.slice(0, 60)], `${key} is the same every time`);
  }
});

test('each carving keeps the box of the plain piece it stands in place of, within a tenth', () => {
  for (const key of KEYS) {
    const [lo, hi] = WAS[LIKE[key] ?? key];
    built[key].computeBoundingBox();
    const { min, max } = built[key].boundingBox;
    ['x', 'y', 'z'].forEach((axis, i) => {
      const slack = 0.1 * (hi[i] - lo[i]);
      assert.ok(Math.abs(min[axis] - lo[i]) <= slack, `${key}: its ${axis} starts at ${min[axis].toFixed(3)}, was ${lo[i]}`);
      assert.ok(Math.abs(max[axis] - hi[i]) <= slack, `${key}: its ${axis} ends at ${max[axis].toFixed(3)}, was ${hi[i]}`);
    });
    assert.ok(max.y * (MODEL_SCALE[key] ?? 1) <= 0.6, `${key} is low enough to see over`);
  }
});

test('each carving is of several tones, and what grows on it is green', () => {
  const tones = (key) => { const c = built[key].getAttribute('color'); const seen = new Set(); let green = 0; for (let i = 0; i < c.count; i++) { seen.add(`${c.getX(i).toFixed(2)},${c.getY(i).toFixed(2)},${c.getZ(i).toFixed(2)}`); if (c.getY(i) > c.getX(i) * 1.25 && c.getY(i) > c.getZ(i) * 1.25) green++; } return { n: seen.size, green: green / c.count }; };
  for (const key of KEYS) assert.ok(tones(key).n >= 4, `${key} has ${tones(key).n} tones`);
  for (const key of ['ruinCourseMoss', 'ruinCourseIvy', 'ruinPostMoss']) assert.ok(tones(key).green > 0.15, `${key} is ${tones(key).green.toFixed(2)} green`);
  for (const key of ['ruinCourseSoot', 'ruinCourseBand', 'ruinCourseDressed']) assert.ok(tones(key).green < 0.02, `${key} is bare`);
});

test('a fight in a ruin is walled in the same stone as its inside', () => {
  for (const set of STONE_SETS) {
    const figures = ruinArenaFigures(() => 0, { site: { q: 12, r: -7 }, set });
    const stone = figures.filter((f) => COURSE_KEYS.includes(f.key) || RUIN_SETS[set].wall.includes(f.key) || RUIN_SETS[set].column.includes(f.key));
    assert.ok(stone.length > 20);
    for (const f of stone) assert.ok(Array.isArray(f.tint) && f.tint.every((v) => v >= TINT_MIN && v <= TINT_MAX), `${f.key} is tinted`);
    assert.ok(new Set(stone.map((f) => f.tint.join())).size > 6, 'one length differs from the next');
    assert.deepEqual(ruinArenaFigures(() => 0, { site: { q: 12, r: -7 }, set }), figures);
  }
  const lumaOf = (set) => { const t = ruinArenaFigures(() => 0, { site: { q: 12, r: -7 }, set }).filter((f) => f.tint).map((f) => luma(f.tint)); return t.reduce((a, b) => a + b, 0) / t.length; };
  assert.ok(lumaOf('cloister') > lumaOf('ashlar') * 1.3);
});
