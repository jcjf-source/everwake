/** What keeps Lantern Isle light on a slow phone: the plainer shapes in its water (render/isle/thin.js), the lamps and
 * sparks drawn together (lights.js), and shaders built on the side (render/linkAhead.js). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { readFileSync } from 'node:fs';
import { gunzipGlb } from '../src/render/glbLoader.js';
import { readCairn } from '../src/render/cairn/model.js';
import { lighting } from '../src/render/cairn/light.js';
import { large } from '../src/render/isle/thin.js';
import { makeLights } from '../src/render/isle/lights.js';
import { makePierShip } from '../src/render/isle/ships.js';
import { isleVisit } from '../src/render/isle/visit.js';
import { linkAhead } from '../src/render/linkAhead.js';

test('only what is big, or is to be spared, is left of a mesh', () => {
  // A strip of three triangles whose corners are points of their own, each shorter than the strip, and two small ones.
  const strip = [0, 0, 0, .4, 0, 0, 0, .4, 0, .4, 0, 0, 0, .4, 0, .4, .4, 0, .4, 0, 0, .8, 0, 0, .4, .4, 0];
  const small = (x) => [x, 0, 0, x + .1, 0, 0, x, .1, 0];
  const position = Float32Array.from([...small(5), ...strip, ...small(7)]), index = Uint16Array.from({ length: 15 }, (_, i) => i);
  assert.deepEqual([...large(position, index, .6)], [3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.deepEqual([...large(position, index, .6, (i) => i === 13)], [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  assert.equal(large(position, index, 0).length, 15);
  assert.equal(large(position, index, 1).length, 0);
});

test('the water shows under half of the island, and no point of it that is not there', async () => {
  const parts = readCairn((await gunzipGlb(readFileSync(new URL('../assets/harbour/isle.glb.gz', import.meta.url)))).buffer);
  const { pos, index } = parts.find((p) => p.name === 'island'), left = large(pos, index, .6);
  assert.ok(left.length % 3 === 0 && left.length < index.length * .45 && left.length > index.length * .2);
  const all = new Set();
  for (let i = 0; i < index.length; i += 3) all.add(`${index[i]},${index[i + 1]},${index[i + 2]}`);
  for (let i = 0; i < left.length; i += 3) assert.ok(all.has(`${left[i]},${left[i + 1]},${left[i + 2]}`));
});

test('the light skiff has a third of the triangles and lies just where the full one does', () => {
  const { uniforms, material } = lighting(), ship = { banner: 1, ranks: { guns: 1 }, refits: { 0: 2 } };
  const full = makePierShip(0, uniforms, ship, { material }), light = makePierShip(0, uniforms, ship, { material, light: true });
  assert.ok(light.object.geometry.index.count < .4 * full.object.geometry.index.count);
  assert.deepEqual([light.ties, light.lantern, light.foot], [full.ties, full.lantern, full.foot]);
  const a = full.object.geometry.boundingBox, b = light.object.geometry.boundingBox;
  for (const end of ['min', 'max']) assert.ok(a[end].distanceTo(b[end]) < .25, end);
  assert.equal(makePierShip(0, uniforms, ship, { material }).object.geometry, full.object.geometry, 'one is not taken for the other');
});

test('lamps and sparks are two draws, and the water shows the lamps alone', () => {
  const lights = makeLights(lighting().uniforms), spots = lights.group.children.filter((o) => o.geometry?.attributes.spot);
  assert.equal(spots.length, 2);
  const [haze, smoke] = spots, show = (level) => {
    lights.show(isleVisit({ harbour: Object.fromEntries(['refuge', 'forge', 'beacon', 'chart', 'yard'].map((id) => [id, level])) }));
    lights.draw(3);
    return haze.geometry.instanceCount;
  };
  const ruin = show(0);
  assert.equal(smoke.visible, false, 'no smoke from a ruin');
  const whole = show(2);
  assert.ok(whole > ruin && smoke.visible);
  lights.mirrored(true);
  assert.ok(haze.geometry.instanceCount < whole - 30 && !smoke.visible);
  lights.mirrored(false);
  assert.ok(haze.geometry.instanceCount === whole && smoke.visible);
  for (const v of haze.geometry.attributes.tint.array) assert.ok(Number.isFinite(v));
  lights.dispose();
});

/** A context that takes two looks to build a program, and a renderer that waits for one as three does. */
function pretend(side = true) {
  let looks = 0, waited = 0, built = 0;
  class Context {
    LINK_STATUS = 1;
    getExtension() { return side ? { COMPLETION_STATUS_KHR: 2 } : null; }
    isContextLost() { return false; }
    createProgram() { return { shaders: [] }; }
    createShader() { return {}; }
    shaderSource(shader, text) { shader.text = text; }
    compileShader(shader) { shader.done = shader.text; }
    attachShader(p, shader) { p.shaders.push(shader); }
    detachShader(p, shader) { p.shaders = p.shaders.filter((s) => s !== shader); }
    getAttachedShaders(p) { return p.shaders; }
    linkProgram(p) { built++; p.linked = p.shaders.map((s) => s.done).join(); }
    deleteProgram(p) { p.gone = true; }
    getProgramInfoLog() { waited++; return ''; }
    getShaderInfoLog() { return ''; }
    getProgramParameter(p, what) { return what === 2 ? ++looks > 2 : what === 1 ? true : 5; }
  }
  const gl = new Context(), made = new Map();
  /** As three does: a program for each kind not met yet. */
  const ask = (...kinds) => {
    for (const kind of kinds) {
      if (made.has(kind)) continue;
      const program = gl.createProgram(), shader = gl.createShader();
      gl.shaderSource(shader, kind);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.linkProgram(program);
      gl.getProgramInfoLog(program);
      made.set(kind, { program, uniforms: gl.getProgramParameter(program, 3) });
    }
  };
  const forget = () => { for (const { program } of made.values()) gl.deleteProgram(program); made.clear(); };
  const seen = () => [...made].map(([kind, { program, uniforms }]) => [kind, program.linked, !!program.gone, uniforms]);
  return { gl, ask, seen, act: () => { ask('stone', 'water'); forget(); }, waited: () => waited, built: () => built };
}
const yes = async () => true;

test('shaders are built on the side, and handed to three with their uniforms', async () => {
  const { gl, ask, act, seen, waited, built } = pretend();
  let waits = 0;
  const hand = await linkAhead(gl, act, async () => { waits++; return true; });
  assert.ok(waits > 0 && waited() === 0 && !seen().length);
  assert.deepEqual(Object.keys(gl), ['LINK_STATUS'], 'the context is itself again');
  hand(() => ask('stone', 'water'));
  assert.deepEqual(seen(), [['stone', 'stone', false, 5], ['water', 'water', false, 5]]);
  assert.equal(built(), 2);
  assert.deepEqual(Object.keys(gl), ['LINK_STATUS']);
});

test('a shader that was not foreseen is built all the same, whatever the order', async () => {
  const { gl, ask, act, seen } = pretend();
  (await linkAhead(gl, act, yes))(() => ask('stone', 'sail', 'water'));
  assert.deepEqual(seen().map(([kind, linked]) => [kind, linked]), [['stone', 'stone'], ['sail', 'sail'], ['water', 'water']]);
});

test('without the extension, or when it is no longer wanted, three is left to itself', async () => {
  const plain = pretend(false), late = pretend();
  assert.equal(await linkAhead(plain.gl, plain.act, yes), null);
  assert.equal(plain.built(), 0);
  assert.equal(await linkAhead(late.gl, late.act, async () => false), null);
  assert.deepEqual(Object.keys(late.gl), ['LINK_STATUS']);
});

test('a scene that is done with is let go, however many come after it', async () => {
  setFlagsFromString('--expose-gc');
  const tidy = runInNewContext('gc'), scenes = [];
  for (let i = 0; i < 4; i++) {
    const { gl, act } = pretend();
    scenes.push(new WeakRef(gl));
    await linkAhead(gl, act, yes);
  }
  for (let i = 0; i < 3; i++) { await new Promise((r) => setTimeout(r, 5)); tidy(); }
  assert.deepEqual(scenes.slice(0, 3).map((s) => s.deref()), [undefined, undefined, undefined]);
});
