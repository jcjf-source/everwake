import * as THREE from '../../vendor/three.module.min.js';
import { passageHull } from '../passageHull.js';
import { sites } from './plan.js';

/** The captain's ship at the pier (a stand-in until the harbour's own hulls are here). */
export function makePierShip(hullId, uniforms, ship = { hullId }) {
  const sun = { value: new THREE.Vector3(-.6, .5, -.6).normalize() };
  const { vessel } = passageHull({ ...ship, hullId }, null, uniforms.time, sun);
  const object = new THREE.Group();
  vessel.scale.setScalar(sites.boat.s / (hullId ? 72 : 1));
  vessel.traverse((o) => { if (o.isMesh) o.name = 'boat'; if (o.isSprite) o.visible = false; if (o.isPointLight) o.intensity = 0; });
  object.add(vessel, new THREE.HemisphereLight(0xffffff, 0x335566, 1.2));
  const s = sites.boat.s;
  return {
    object, ties: [[-.916 * s, .292 * s, -.219 * s], [.937 * s, .32 * s, -.129 * s]], lantern: [-.481 * s, .544 * s, .2 * s],
    dispose() { object.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); },
  };
}
