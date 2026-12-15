/**
 * The air inside (render/interiorAir.js): the heart's beat and the crystals' breath stay in their
 * bounds, and the air is drawn only inside, over floor that has been seen, with a shaft only in a
 * ruin whose court has been seen. A look only: nothing here reads or changes the game.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.min.js';
import { AIR_LIGHTS, AIR_SETS, createInteriorAir, crystalBreath, heartBeat, HEART } from '../src/render/interiorAir.js';
import { caveInterior, ruinInterior } from '../src/world/interiorGen.js';
import { FOG } from '../src/world/mapMemory.js';
import { dayLightAt } from '../src/render/dayLight.js';

test('a heart beats twice a beat and rests between; a crystal breathes within ±1', () => {
  const steps = 400;
  const samples = Array.from({ length: steps }, (_, i) => heartBeat((i / steps) * HEART.period));
  assert.ok(Math.max(...samples) > 0.9 && Math.max(...samples) < 1.2, 'a beat swells to about 1');
  assert.ok(Math.min(...samples) >= 0 && Math.min(...samples) < 0.02, 'and rests near 0');
  // Two swells: count the rises past a half.
  let swells = 0;
  for (let i = 1; i < steps; i++) if (samples[i - 1] < 0.45 && samples[i] >= 0.45) swells++;
  assert.equal(swells, 2);
  assert.ok(Math.abs(heartBeat(0.3) - heartBeat(0.3 + HEART.period)) < 1e-9, 'it comes round each period');
  for (let t = 0; t < 60; t += 0.37) assert.ok(Math.abs(crystalBreath(t, 1.3)) <= 1);
});

/** A frame inside `layout` where `seen` hexes are seen (a stand-in for main.js's). */
function frameIn(layout, seen, extra = {}) {
  const key = (h) => `${h.q},${h.r}`;
  const known = new Set(seen.map(key));
  return {
    inside: 0.5,
    view: { zoom: 1, heightAt: () => 17.1 },
    fog: { stateAt: (h) => (known.has(key(h)) ? FOG.VISIBLE : FOG.UNKNOWN) },
    interiorScene: { layout, chambers: [], nooks: [], sky: 'clear', ...extra },
  };
}

function lights() {
  return Array.from({ length: AIR_LIGHTS }, () => new THREE.PointLight(0xffffff, 0, 3));
}

test('the air is drawn only inside, over seen floor, with no more motes than its cap', () => {
  const scene = new THREE.Scene();
  const air = createInteriorAir(scene, { uTime: { value: 0 } });
  const [motes, floor, shaft] = scene.children;
  const cave = caveInterior(1234, { q: 5, r: -9 }, 3);

  air.fill({ view: { zoom: 1, heightAt: () => 0 }, cells: [] }, lights());
  assert.equal(motes.visible || floor.visible || shaft.visible, false, 'nothing on the land');
  assert.equal(air.set, null);

  air.fill(frameIn(cave, cave.floor.slice(0, 4)), lights());
  assert.equal(air.set, AIR_SETS.cave);
  assert.ok(motes.visible && floor.visible);
  assert.equal(shaft.visible, false, 'no shaft under ground');
  assert.equal(motes.geometry.drawRange.count, 4 * AIR_SETS.cave.perHex, 'a few motes over each hex seen');

  air.fill(frameIn(cave, cave.floor), lights());
  assert.ok(motes.geometry.drawRange.count <= 340);
  air.setScale(0.4);
  air.fill(frameIn(cave, cave.floor), lights());
  assert.ok(motes.geometry.drawRange.count <= Math.round(AIR_SETS.cave.perHex * 0.4) * cave.floor.length, 'fewer at a lower quality');
});

test('a ruin has its shaft once its court is seen, leaning no further than allowed, and beats only with time', () => {
  const scene = new THREE.Scene();
  const air = createInteriorAir(scene, { uTime: { value: 0 } });
  const shaft = scene.children[2];
  const ruin = ruinInterior(99, { q: 0, r: 0 }, 3, { ring: [0, 2] });
  air.fill(frameIn(ruin, [ruin.mouth]), lights());
  assert.equal(air.set, AIR_SETS.ruin);
  assert.equal(shaft.visible, false, 'not before the court is seen');
  air.fill(frameIn(ruin, ruin.floor), lights());
  assert.equal(shaft.visible, true);
  for (const turn of [0, 20, 40, 60, 80]) {
    air.tick(1, dayLightAt(turn));
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(shaft.quaternion);
    assert.ok(Math.hypot(up.x, up.z) / up.y <= 0.56, `the shaft at turn ${turn} stands steep`);
  }
  // With nothing allowed to move (reduced motion), a heart seen does not beat.
  const heart = ruin.chambers.find((c) => c.heart);
  const chambers = [{ ...heart, opened: false, tell: 'altar' }];
  const beats = (motion) => {
    const sc = new THREE.Scene();
    const a = createInteriorAir(sc, { uTime: { value: 0 } }, { motion });
    a.fill(frameIn(ruin, ruin.floor, { chambers }), lights());
    a.tick(motion ? 0.05 : 0, dayLightAt(10));
    return sc.children[1].material.uniforms.uHeart.value.z;
  };
  assert.ok(beats(true) > 0.5, 'a heart seen and unopened beats');
  assert.equal(beats(false), 0, 'and with reduced motion it is still');
});
