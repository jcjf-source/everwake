import * as THREE from '../../vendor/three.module.min.js';
import { lighting } from '../cairn/light.js';
import { sites, ties, offset } from './plan.js';
import { destination, standing } from './visit.js';
import { makeLights } from './lights.js';
import { makeMooring } from './mooring.js';
import { makePierShip, surface } from './ships.js';
import { large } from './thin.js';
import { linkAhead } from '../linkAhead.js';
import { waveTile, foamTile } from '../seaDetail.js';
import { makeTide } from './tide.js';

const PEOPLE = ['wanderer', 'look:cloak', 'gear:armor', 'gear:charm'];
/** On the lighter tiers the water shows a plainer island: only what is this big (metres), and whatever shines (the Cairn
 * shader's surfaces for lamplight, coloured glass and glowing cuts). Which that is, is worked out once for a page. */
const SEEN = .6, SHINING = 1 << 6 | 1 << 11 | 1 << 14, kept = new WeakMap();
function plainer(geometry) {
  const { index: { array }, attributes } = geometry, { position, bake } = attributes, plain = new THREE.BufferGeometry();
  if (!kept.has(array)) kept.set(array, large(position.array, array, SEEN, (i) => (SHINING >> bake.array[4 * i + 2] & 1) === 1));
  for (const key in attributes) plain.setAttribute(key, attributes[key]);
  plain.setIndex(new THREE.BufferAttribute(kept.get(array), 1));
  plain.boundingSphere = geometry.boundingBox.getBoundingSphere(new THREE.Sphere());
  return plain;
}
/** The camera's distance for each metre it shows, and its nearest and farthest. */
const REACH = 2, NEAREST = 14, FARTHEST = 38;

/** What every sea of the dock's is drawn with: worked out once for the page, some 30 ms each on a quick computer. */
export const AHEAD = [waveTile, foamTile];

/** Stand `camera` so that `view` (visit.js `fit`) fills the free part of `box`. */
export function pointCamera(camera, { centre, zoom, yaw, pitch }, box) {
  const free = Math.max(1, box.w - box.left - box.right);
  const span = 10 / zoom, distance = Math.max(NEAREST, Math.min(FARTHEST, span * REACH));
  camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    .multiplyScalar(distance).add(new THREE.Vector3(...centre));
  camera.lookAt(...centre);
  camera.fov = 360 / Math.PI * Math.atan(.5 * box.h * span / (free * distance));
  camera.aspect = box.w / box.h;
  // The middle of the free part, not of the canvas, is what the camera looks at.
  camera.setViewOffset(box.w, box.h, (box.right - box.left) / 2, (box.bottom - box.top) / 2, box.w, box.h);
  camera.updateMatrixWorld();
}

/** What stands and what burns on the island now, for the model's `meshes` by name. */
export function dress(meshes, visit) {
  for (const [name, m] of meshes) {
    m.visible = standing(name, visit);
    const own = m.material.uniforms;
    // Nothing burns in a ruin.
    if (name.startsWith('ruin:')) own.lightUp.value = 0;
    if (name === 'lanterns') own.lightUp.value = Number(visit.lanterns);
    if (name === 'gear:armor') own.tint.value.set(...(visit.mail ? [.88, 1.01, 1.12] : [.82, .58, .39]));
  }
}

/** One WebGL scene of Lantern Isle for as long as the page keeps its canvas. `parts` are the model's meshes (readCairn).
 * `wait`: see linkAhead.js. */
export function createStage(canvas, context, parts, quality, wait = () => new Promise((r) => setTimeout(r, 12, true))) {
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true, stencil: false });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(29, 1, .2, 114);
  const { uniforms: u, material } = lighting();
  const lights = makeLights(u), mooring = makeMooring(ties);
  /** The meshes with a plainer shape for the water, by name: `[mesh, its own, the plainer]`. Each gets it when it is
   * first seen there. */
  const doubles = new Map(), light = quality.tier !== 'high';
  const double = (mesh) => {
    doubles.get(mesh.name)?.[2].dispose();
    doubles.set(mesh.name, [mesh, mesh.geometry, plainer(mesh.geometry)]);
  };
  const sea = makeTide(u.time, quality, (on) => {
    lights.mirrored(on);
    if (on && light) for (const mesh of [...meshes.values(), ship.object]) if (mesh.visible && doubles.get(mesh.name)?.[0] !== mesh) double(mesh);
    for (const [mesh, own, plain] of doubles.values()) mesh.geometry = on ? plain : own;
  });
  const ray = new THREE.Raycaster(), meshes = new Map(), rises = new Map();
  for (const { name, pos, index, pigment, bake } of parts) {
    if (name === 'look:nell') continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('pigment', new THREE.BufferAttribute(pigment, 4, true));
    geo.setAttribute('bake', new THREE.BufferAttribute(bake, 4, true));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, surface(u, material));
    mesh.name = name;
    mesh.material.uniforms.seated.value = Number(PEOPLE.includes(name));
    meshes.set(name, mesh);
    scene.add(mesh);
  }
  scene.add(sea.water, lights.group, mooring.group);
  // Under way while the ship is built. (She is painted as the island is.)
  const painted = [];
  scene.traverse((o) => { if (o.material) painted.push(o); });
  const ask = () => { for (const o of painted) renderer.compile(o, camera); };
  const linked = linkAhead(context, () => { ask(); for (const o of painted) o.material.dispose(); }, wait).catch(() => null);

  let ship = null, shipKey = '', targets = [], afloat = 1, shown = null, marked = '', gain = null;
  function fitOut({ id, key, ship: seen }) {
    if (key === shipKey) return;
    shipKey = key;
    if (ship) { scene.remove(ship.object); ship.dispose(); }
    ship = makePierShip(id, u, seen, { material, light: quality.tier === 'low' });
    ship.object.rotation.order = 'YXZ';
    scene.add(ship.object);
    mooring.tie(ship);
    sea.float(ship);
  }
  function update(visit) {
    shown = visit;
    u.skyLight.value.set(...visit.sky.light);
    u.rimLight.value.set(...visit.sky.rim);
    u.mist.value.set(...visit.sky.mist);
    u.wake.value = visit.sky.wake;
    u.cloak.value.set(...visit.cloak).multiplyScalar(1.39 / 255);
    u.lantern.value.set(...visit.lantern).multiplyScalar(1 / 255);
    fitOut(visit.hull);
    dress(meshes, visit);
    lights.show(visit);
    targets = [...meshes.values()].filter((m) => m.visible && destination(m.name, visit));
    targets.push(ship.object);
    highlight(marked);
  }
  function highlight(id) {
    marked = id;
    for (const [name, m] of meshes) m.material.uniforms.selection.value = id && destination(name, shown)?.station === id ? .72 : 0;
    ship.object.material.uniforms.selection.value = id === 'boat' ? .72 : 0;
  }

  /** How far in she is: 0 out on the water, 1 at the pier with her lines made fast. */
  function berth(t) { afloat = t; }
  function sail(time) {
    const { at, yaw } = sites.boat, away = (1 - afloat) ** 2, o = ship.object;
    // She comes up from the left with her way still on, and swings in to the quay.
    const [x, , z] = offset(sites.boat, -6.4 * away, 0, 1.9 * away * (1 - afloat * .4));
    o.position.set(x, at[1] + .044 * Math.sin(time * 1.358 + 1.654) - .014 * Math.cos(2.176 * time), z);
    o.rotation.set(.035 * Math.sin(1.36 * time) - .05 * away, yaw + .014 * Math.cos(time * .64) + .3 * away * afloat, .027 * Math.cos(1.31 * time) + .03 * away);
    o.updateMatrixWorld();
    sea.follow(o, 1 - afloat);
    mooring.move(o, Math.max(0, (afloat - .82) / .18));
    lights.follow(ship);
  }
  /** A repair or the lamp just gained, `t` from 0 to 1: the building comes up out of its own footing in a shower of sparks. */
  function rise(next, t) {
    gain = t < 1 ? next : null;
    const grown = 1 - .77 * Math.pow(1 - Math.min(1, t * 2.1), 3);
    if (next.kind === 'level') {
      const base = sites[next.station].at[1];
      for (const [name, m] of meshes) {
        if (!m.name.endsWith(':' + next.station) || !m.visible) continue;
        m.scale.y = grown;
        m.position.y = base * (1 - grown);
        rises.set(name, m);
      }
    }
    lights.rise(gain, t);
    if (t === 1) {
      for (const m of rises.values()) { m.scale.y = 1; m.position.y = 0; }
      rises.clear();
    }
  }

  let centre = [0, 0, 0], yaw = 0;
  function view(next, box) {
    ({ centre, yaw } = next);
    pointCamera(camera, next, box);
  }
  function draw(time, tier, moved) {
    u.time.value = time;
    sail(time);
    lights.draw(time);
    sea.reflect(renderer, scene, camera, centre, yaw, moved || afloat < 1, tier);
    renderer.render(scene, camera);
  }
  function hit(x, y) {
    ray.setFromCamera({ x: x * 2 - 1, y: 1 - y * 2 }, camera);
    return ray.intersectObjects(targets, false)[0]?.object.name ?? '';
  }
  return {
    meshes, camera, renderer, view, draw, hit, update, highlight, berth, rise, sky: sea.sky,
    setSize(w, h, dpr = 1) { renderer.setDrawingBufferSize(w, h, dpr); lights.grain(dpr); },
    /** Everything left to do before the island is first seen, in pieces: `breath` is awaited between them and says
     * whether to go on. */
    async warm(breath = async () => true) {
      if (light) for (const mesh of [meshes.get('island'), ship.object]) {
        double(mesh);
        if (!await breath()) return;
      }
      (await linked)?.(ask);
      // Without that three waits for each shader as it builds it.
      for (const o of painted) {
        const { length } = renderer.info.programs;
        renderer.compile(o, camera);
        if (renderer.info.programs.length > length && !await breath()) return;
      }
      // Drawn once out of sight, everything lit: that sends the shapes and pictures to the card.
      renderer.setDrawingBufferSize(16, 12, 1);
      pointCamera(camera, { centre: [0, 2, 0], zoom: .3, yaw: 0, pitch: .45 }, { w: 16, h: 12, top: 0, right: 0, bottom: 0, left: 0 });
      lights.warm(() => draw(0, quality, true));
    },
    /** Give the picture's memory back until the next `setSize`. */
    rest() { renderer.setDrawingBufferSize(1, 1, 1); sea.rest(); },
    dispose() {
      u.grain.value.dispose();
      ship?.dispose();
      sea.dispose();
      scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
      for (const [, , plain] of doubles.values()) plain.dispose();
      lights.dispose();
      renderer.dispose();
    },
  };
}
