/**
 * What a country lays on the sites that are found in all of them (camps,
 * shrines, ruins, waystones, caves …), so that the same model is not the
 * same place twice: leaves in the Emberwood, moss in the Drownmoor, lichen on
 * the Barrow Downs, ash in the Ashen Waste, snow in the Pale Reach, and a
 * pale mould that gives its own light in the Gloamwood. The models are as
 * they are in the pack: the figure shader (glFigures.js) lays the colour on
 * the faces that look up, in patches, and the figure is tinted a little.
 *
 * A dressing is one number on the figure, `dress`: which one (its place in
 * LAYERS, from 1) plus how thickly it lies (0…0.95). 0, or none: bare.
 * The landmarks (landmarkSites.js) are each their own country's already.
 */
import { hashCoords } from '../core/hash.js';

/** Colours 0…255; `lay`: how thickly it lies at most; `drop`: how far it comes down the sides; `tint`: what the model's own colours are multiplied by; `glow`: how far it gives off light. */
export const LAYERS = Object.freeze([
  { country: 'greenwood', colour: [84, 108, 50], lay: 0.7, drop: 0.25, tint: [0.92, 1, 0.84], glow: 0 },
  { country: 'emberwood', colour: [140, 66, 24], lay: 0.58, drop: 0.15, tint: [1.02, 0.89, 0.76], glow: 0 },
  { country: 'drownmoor', colour: [78, 96, 44], lay: 0.92, drop: 0.5, tint: [0.72, 0.84, 0.68], glow: 0 },
  { country: 'barrowdowns', colour: [164, 156, 98], lay: 0.72, drop: 0.3, tint: [0.98, 0.92, 0.98], glow: 0 },
  { country: 'ashlands', colour: [82, 76, 76], lay: 0.95, drop: 0.35, tint: [0.56, 0.48, 0.46], glow: 0 },
  { country: 'palereach', colour: [232, 238, 246], lay: 0.95, drop: 0.3, tint: [0.82, 0.95, 1.12], glow: 0 },
  { country: 'gloamwood', colour: [120, 190, 168], lay: 0.7, drop: 0.35, tint: [0.72, 0.7, 1], glow: 0.35 },
].map((l) => Object.freeze(l)));

/** Sites that are light itself, or lie open for a moment only: nothing settles on them. */
const BARE = new Set(['anomaly', 'pass']);

/**
 * What the figure of a site of `type` in hex `at` of `country` takes: `{ dress, tint }`, or nothing where it stays as it
 * is. How thickly it lies differs from site to site, by hash.
 */
export function dressAt(country, at, type) {
  const i = LAYERS.findIndex((l) => l.country === country);
  if (i < 0 || BARE.has(type)) return null;
  const { lay, tint } = LAYERS[i];
  return { dress: i + 1 + Math.min(0.95, lay * (0.6 + 0.4 * hashCoords(at.q, at.r, 431))), tint };
}

const vec = (c) => `vec3(${c.map((v) => (v / 255).toFixed(4)).join(', ')})`;
const pick = (of) => LAYERS.map((l, i) => `${i < LAYERS.length - 1 ? `k < ${i + 1}.5 ? ` : ''}${of(l)}${i < LAYERS.length - 1 ? ' : ' : ''}`).join('');

/** Shared by the figure's two shaders: the dressing, and where on the model the point is. */
export const DRESSING_VARYING = 'varying float vDress; varying vec3 vDressAt;';
/** In the fragment shader once the normal is known (glKit.js `fNormal`): lays the colour over the model's. */
export const DRESSING_GLSL = `
  float dressGlow = 0.0;
  if (vDress > 0.5) {
    float k = floor(vDress + 0.02);
    float lay = fract(vDress + 0.02);
    float up = dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
    vec3 p = vDressAt * 9.0;
    // (Patches: three waves across each other, cheap, and the same on the model wherever the map is turned.)
    float patchy = 0.5 + 0.5 * sin(p.x * 1.3 + 2.0 * sin(p.z * 0.9 + p.y)) * sin(p.z * 1.7 - p.y * 1.1 + 1.3 * sin(p.x * 0.7));
    float drop = ${pick((l) => l.drop.toFixed(2))};
    float on = smoothstep(0.5 - drop, 0.85 - drop * 0.6, up + (patchy - 0.5) * 0.5) * lay * smoothstep(1.02 - lay, 1.3 - lay, patchy + 0.5 * lay) * (1.0 - min(1.0, vGlow * 2.0));
    vec3 worn = pow(${pick((l) => vec(l.colour))}, vec3(2.2)); // (to linear light)
    diffuseColor.rgb = mix(diffuseColor.rgb, worn * (0.85 + 0.3 * patchy), on);
    dressGlow = on * ${pick((l) => l.glow.toFixed(2))};
  }`;
