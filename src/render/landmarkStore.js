/**
 * The carved landmarks (landmarkModels.js), each carved once and kept. One is the dearest thing the game builds (a tenth
 * to a third of a second, several times that on a phone), and it was built in the frame that first showed it, and again
 * for a fight beside it. So those the wanderer is coming near are carved beforehand by a worker (`warmLandmarks`,
 * landmarkWorker.js), off the page's own thread. One asked for before it is ready, or where there are no module workers,
 * is carved there and then, as ever: the same numbers either way.
 */
import * as THREE from '../vendor/three.module.min.js';
import { buildLandmark } from './landmarkModels.js';

/** @type {Map<string, THREE.BufferGeometry>} */
const carved = new Map();
/** Asked of the worker and not back yet. */
const asked = new Set();
let worker = null;
let failed = false;

/** A geometry of its own over the same numbers (nothing here writes to them: glKit.js Pool takes a copy). */
function share(geo) {
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(geo.attributes)) out.setAttribute(name, new THREE.BufferAttribute(a.array, a.itemSize, a.normalized));
  Object.assign(out.userData, geo.userData);
  return out;
}

/** The geometry of landmark `key`, as buildLandmark gives it. */
export function landmarkGeometry(key) {
  if (!carved.has(key)) carved.set(key, buildLandmark(key));
  return share(carved.get(key));
}

/** A geometry as plain arrays, to be sent from the worker, and back again. */
export const packGeometry = (geo) => ({
  attributes: Object.entries(geo.attributes).map(([name, a]) => ({ name, array: a.array, size: a.itemSize, normalized: a.normalized })),
  userData: geo.userData,
});
export function unpackGeometry({ attributes, userData }) {
  const geo = new THREE.BufferGeometry();
  for (const a of attributes) geo.setAttribute(a.name, new THREE.BufferAttribute(a.array, a.size, a.normalized));
  Object.assign(geo.userData, userData);
  return geo;
}

/** Have the landmarks `keys` carved in the background, those that are not yet. The worker goes once it has no more to do. */
export function warmLandmarks(keys) {
  const wanted = keys.filter((key) => !carved.has(key) && !asked.has(key));
  if (!wanted.length || failed || typeof Worker !== 'function') return;
  const stop = () => { worker?.terminate(); worker = null; asked.clear(); };
  if (!worker) {
    try { worker = new Worker(new URL('./landmarkWorker.js', import.meta.url), { type: 'module' }); } catch { failed = true; return; }
    worker.onerror = () => { failed = true; stop(); };
    worker.onmessage = ({ data }) => {
      asked.delete(data.key);
      if (!carved.has(data.key)) carved.set(data.key, unpackGeometry(data.geometry));
      if (!asked.size) stop();
    };
  }
  for (const key of wanted) { asked.add(key); worker.postMessage(key); }
}
