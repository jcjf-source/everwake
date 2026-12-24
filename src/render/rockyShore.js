/** The spray where a wave breaks on rock (crags.js). One instance is one side of a hex: a fan of drops and a few puffs
 * of white, thrown up and out and falling back. The shader reads the beach's own clock (strand.js `strandBeat`), so a
 * burst goes up as its wave gets there. Nothing is moved by script, and with the water held still none is drawn. */
import * as THREE from '../vendor/three.module.min.js';
import { strandBeat } from './strand.js';

/** When in its wave a burst goes up, and how much of the wave's time it takes. */
const HIT = 0.09, LIFE = 0.2;

/** The boulders at one side of a hex (`roll(salt)`: 0…1): how far along the side from its middle, how far out from the
 * land's edge, how wide and how tall. Those in the middle lie low: that is where a captain wades across. */
export function bouldersAt(roll) {
  const all = [];
  for (let n = 0; n < 6; n++) {
    const r = (k) => roll(n * 5 + k);
    const along = (n + 0.2 + 0.6 * r(0)) / 6 - 0.5, middle = Math.abs(along) < 0.2;
    const wide = middle ? 0.07 + 0.06 * r(1) : 0.13 + 0.13 * r(1) * r(1) + 0.05 * r(3);
    all.push({ along, out: wide * 0.45 + (middle ? 0.16 : 0.11) * r(2), wide, tall: wide * (middle ? 0.75 : 0.78 + 0.42 * r(3)) });
  }
  // Now and then one stands off by itself, with the sea all round it.
  if (roll(31) < 0.3) all.push({ along: (roll(32) - 0.5) * 0.7, out: 0.3 + 0.14 * roll(33), wide: 0.1 + 0.06 * roll(34), tall: 0.13 + 0.07 * roll(34) });
  return all.sort((p, q) => q.wide - p.wide);
}

/** A boulder about 1 across each way from its middle: a lump with its faces knocked flat, darker below. */
export function boulderGeometry(random) {
  const geo = new THREE.IcosahedronGeometry(1, 1), at = geo.attributes.position, colour = [];
  const cuts = Array.from({ length: 7 }, () => {
    const v = new THREE.Vector3(random() * 2 - 1, random() * 1.5 - 0.4, random() * 2 - 1).normalize();
    return [v, 0.62 + 0.24 * random()];
  });
  const p = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i);
    for (const [way, depth] of cuts) { const past = p.dot(way) - depth; if (past > 0) p.addScaledVector(way, -past); }
    at.setXYZ(i, p.x, p.y, p.z);
  }
  for (let i = 0; i < at.count; i += 3) {
    const low = (at.getY(i) + at.getY(i + 1) + at.getY(i + 2)) / 3, shade = 0.78 + 0.16 * random() + 0.2 * Math.min(0.6, low);
    for (let k = 0; k < 9; k++) colour.push(shade);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  geo.setAttribute('aSnowAt', new THREE.Float32BufferAttribute(new Float32Array(at.count), 1));
  geo.computeVertexNormals();
  return geo;
}

/** Each drop is a quad. `position` is how far it is thrown (x out from the land, z along it) and how high (y), `aDrop` when
 * it leaves, its size, and 0 for a drop or 1 for a puff. */
export function sprayGeometry(random, drops = 44, puffs = 9) {
  const reach = [], corner = [], drop = [], index = [];
  for (let i = 0; i < drops + puffs; i++) {
    const puff = i >= drops, along = random() * 2 - 1, up = random();
    // The middle of the fan goes highest.
    const y = (puff ? 0.22 + 0.5 * up : 0.3 + 0.85 * up * up) * (1 - 0.5 * along * along);
    const at = [(puff ? 0.02 : -0.16) + 0.42 * random() * (puff ? 0.5 : 1), y, along * (puff ? 0.36 : 0.48)];
    const own = [random() * 0.32, puff ? 0.17 + 0.11 * random() : 0.016 + 0.03 * random() ** 3, Number(puff)];
    for (const c of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { reach.push(...at); corner.push(...c); drop.push(...own); }
    index.push(...[0, 1, 2, 0, 2, 3].map((v) => v + i * 4));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(reach, 3));
  geo.setAttribute('aCorner', new THREE.Float32BufferAttribute(corner, 2));
  geo.setAttribute('aDrop', new THREE.Float32BufferAttribute(drop, 3));
  geo.setIndex(index);
  return geo;
}

export function sprayMaterial({ uWaterTime, uWaterQ, uStorm, uNight }, noise) {
  return new THREE.ShaderMaterial({
    uniforms: { uWaterTime, uWaterQ, uStorm, uNight },
    transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec2 aCorner; attribute vec3 aDrop; attribute float aVeil;
      uniform float uWaterTime; uniform float uWaterQ; uniform float uStorm;
      varying vec2 vAt; varying vec3 vDrop;
      ${noise}
      ${strandBeat}
      void main() {
        vec2 at = instanceMatrix[3].xz;
        float beat = strandTime(at,vn(at*1.15+4.2)-.5)-${HIT};
        // No two waves are as strong. Some only slap at the rock.
        float force = .42+.83*h21(vec2(mod(floor(beat),61.),17.)+at*.37);
        force *= 1.+.55*uStorm;
        float age = (fract(beat)/${LIFE}-aDrop.x)/(1.-.32);
        gl_Position = vec4(2.,2.,2.,1.);
        if (age > 0. && age < 1.) {
          vec3 p = position*vec3((.12+.88*age),4.*age*(1.-age)*force,(.35+.65*age));
          vec4 eye = viewMatrix*modelMatrix*instanceMatrix*vec4(p,1.);
          float size = aDrop.y*(aDrop.z > .5 ? (.55+.95*age)*(.55+.5*force) : 1.15-.5*age);
          eye.xy += aCorner*size;
          vAt = aCorner;
          vDrop = vec3(aDrop.z,(aDrop.z > .5 ? .72*(1.-age)*smoothstep(0.,.10,age) : .92*(1.-smoothstep(.7,1.,age)))*min(1.,force*1.2)*(1.-aVeil),aDrop.x*40.);
          gl_Position = projectionMatrix*eye;
        }
      }`,
    fragmentShader: `
      uniform float uStorm; uniform float uNight;
      varying vec2 vAt; varying vec3 vDrop;
      ${noise}
      void main() {
        float d = dot(vAt,vAt);
        if (d > 1.) discard;
        float a = 1.-smoothstep(.25,1.,d);
        if (vDrop.x > .5) a *= smoothstep(.34,.78,vn(vAt*2.4+vDrop.z)*.55+vn(vAt*7.3-vDrop.z)*.55);
        vec3 c = vec3(.95,.93,.92)*(1.-.20*uStorm-.30*uNight);
        gl_FragColor = vec4(c,a*vDrop.y);
      }`,
  });
}
