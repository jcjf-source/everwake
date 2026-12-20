import * as THREE from '../../vendor/three.module.min.js';
import { readCairn } from './model.js';
import { lighting } from './light.js';
import { makeStream } from './stream.js';
import { makeFire } from './fire.js';
import { makeAir } from './air.js';
import { makeLeaves } from './leaves.js';
import { makeFlock } from './flock.js';
import { makePennant } from './pennant.js';
import { CANDLES } from '../sanctuaryScene.js';
import { plots } from './plan.js';
import { destination } from './visit.js';
import { windAt } from './weather.js';

function createStage(canvas, context, bytes) {
  const parts = readCairn(bytes);
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true, stencil: false });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(20, 1, .2, 84);
  const lights = lighting(), meshes = new Map();
  const ray = new THREE.Raycaster();
  for (const { name, pos, index, pigment, bake } of parts) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('pigment', new THREE.BufferAttribute(pigment, 4, true));
    geo.setAttribute('bake', new THREE.BufferAttribute(bake, 4, true));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    const mesh = new THREE.Mesh(geo, lights.material());
    mesh.material.uniforms.grove.value = Number(name === 'trees');
    mesh.material.uniforms.seated.value = Number(['wanderer', 'look:cloak', 'gear:armor', 'gear:charm'].includes(name));
    mesh.name = name;
    meshes.set(name, mesh);
    scene.add(mesh);
  }
  const u = lights.uniforms;
  const pennant = makePennant(u, meshes.get('gate').material.uniforms.selection);
  // The tall stones have thousands of triangles and a lot of empty space
  // inside their bounding spheres. Reject misses against their boxes first.
  // Leave the animated pennant on its own bounds as the cloth changes shape.
  const pickable = [...meshes.values()].filter(m => !['island', 'trees', 'meadow', 'banks'].includes(m.name));
  for (const m of pickable) m.geometry.computeBoundingBox();
  const targets = [pennant.mesh];
  const flock = makeFlock(u);
  const effects = [pennant.mesh, flock, makeStream(u), makeFire(u), makeAir(u, false), makeAir(u, true), makeLeaves(u)];
  scene.add(...effects);
  function update(visit) {
    // A defeat dims the clearing without inventing rain on a quiet return.
    u.skyLight.value.set(...visit.sky.light);
    if (visit.lost) u.skyLight.value.multiplyScalar(.85);
    u.rimLight.value.set(...visit.sky.rim);
    u.mist.value.set(...visit.sky.mist);
    u.wake.value = visit.band;
    flock.visible = visit.band <= .5;
    u.fireSize.value = visit.fire;
    u.workshop.value = visit.shown.has('workbench') ? 1 : 0;
    u.forge.value = visit.shown.has('armoury') ? 1 : 0;
    u.cloak.value.set(...visit.cloak).multiplyScalar(1.39 / 255);
    u.lantern.value.set(...visit.lantern).multiplyScalar(1 / 255);
    u.planted.value = Object.keys(plots).map(id => Number(visit.built.has(id)));
    for (const [name, m] of meshes) {
      const [kind, key] = name.split(':');
      const mat = m.material, own = mat.uniforms;
      const accent = hex => own.accent.value.set(...[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255));
      if (kind === 'build') {
        const preview = key === visit.project && !visit.built.has(key);
        m.visible = preview || visit.built.has(key);
        own.preview.value = Number(preview);
        if (mat.transparent !== preview) {
          mat.transparent = preview;
          mat.depthWrite = !preview;
          mat.needsUpdate = true;
        }
      }
      if (kind === 'tool') m.visible = visit.tools.has(key);
      if (kind === 'mark') own.lightUp.value = Number(visit.marks.has(key));
      if (kind === 'rune') own.lightUp.value = visit.ranks.get(key) ?? 0;
      if (kind === 'lamp') {
        m.visible = visit.candles.has(key);
        accent(CANDLES[key][2]);
      }
      if (kind === 'heart') {
        m.visible = !!visit.heart;
        if (m.visible) accent(visit.heart);
      }
      if (kind === 'gear') {
        m.visible = visit.gear.has(key);
        if (key === 'armor') own.tint.value.set(...(visit.mail ? [.88, 1.01, 1.12] : [.82, .58, .39]));
      }
      if (kind === 'armoury' || kind === 'workbench') {
        const shown = visit.shown.has(kind);
        own.lightUp.value = Number(shown);
        own.tint.value.setScalar(shown ? 1 : .68);
      }
    }
    targets.length = 1;
    for (const m of pickable) if (m.visible) targets.push(m);
  }
  function highlight(id, visit) {
    for (const [name, m] of meshes) {
      const active = id && destination(name, visit)?.station === id;
      m.material.uniforms.selection.value = active ? .86 : 0;
    }
  }
  const setSize = (width, height, dpr = 1) => {
    renderer.setDrawingBufferSize(width, height, dpr);
    camera.aspect = width / height;
  };
  function view(centre = [0, .08, 0], zoom = 1, yaw = 0, pitch = .389) {
    const span = Math.max(13.12, 20.16 / camera.aspect) / zoom;
    const distance = 41 / Math.sqrt(zoom);
    camera.position.set(...centre);
    camera.position.x += distance * Math.sin(yaw) * Math.cos(pitch);
    camera.position.y += distance * Math.sin(pitch);
    camera.position.z += distance * Math.cos(yaw) * Math.cos(pitch);
    camera.lookAt(...centre);
    camera.fov = 360 / Math.PI * Math.atan(span / (distance * 2));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  function draw(time = 0) {
    u.time.value = time;
    const wind = windAt(time, u.wake.value);
    u.wind.value.set(wind.speed, wind.travel);
    pennant.fly(time);
    u.ember.value = 1 + .078 * Math.sin(time * 7.29) + .047 * Math.sin(time * 12.23 + 1);
    u.warmth.value[0] = 1.21 * u.ember.value * u.fireSize.value;
    u.warmth.value[1] = .94 * u.ember.value * u.forge.value;
    u.warmth.value[2] = .4 * u.forge.value;
    for (let j = 3; j < 6; j++) u.warmth.value[j] = .451 * u.workshop.value;
    renderer.render(scene, camera);
  }
  function hit(x, y) {
    ray.setFromCamera({ x: x * 2 - 1, y: 1 - y * 2 }, camera);
    return ray.intersectObjects(targets, false)[0]?.object.name;
  }
  function dispose() {
    lights.uniforms.grain.value.dispose();
    for (const mesh of [...meshes.values(), ...effects]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    renderer.dispose();
  }
  return { meshes, camera, lights, draw, view, setSize, hit, update, highlight, dispose };
}

export { createStage };
