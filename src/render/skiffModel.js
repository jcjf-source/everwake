/**
 * The Lantern Skiff's model (tools/blender/build_skiff.py -> assets/models/lantern-skiff.glb.gz): read here,
 * handed to the map's figures as `coast:boat0`, and kept for skiffStage.js, which draws her close to.
 *
 * Only the Reach loads this file. If the model will not open, the map keeps its carved boat (carvedBoats.js)
 * and the deck its painted one (voyageArt.js).
 */
import * as THREE from '../vendor/three.module.min.js';
import { glbChunks, gunzipGlb, readAccessor } from './glbLoader.js';
import { supplyModel } from './figureModels.js';

/** What a surface is made of, by how its material's name starts; the number is the shader's (skiffStage.js). */
export const KINDS = Object.freeze({ wood: 0, paint: 1, cloth: 2, rope: 3, metal: 4, glass: 5 });
const URL_ = new URL('../../assets/models/lantern-skiff.glb.gz', import.meta.url);

/** Every mesh of the file by name, each one indexed geometry, its materials folded into attributes. */
export function readSkiff(bytes) {
  const { gltf, bin } = glbChunks(bytes);
  return new Map(gltf.meshes.map((mesh) => [mesh.name, geometryOf(gltf, bin, mesh)]));
}

function geometryOf(gltf, bin, mesh) {
  const parts = mesh.primitives.map((p) => ({
    index: readAccessor(gltf, bin, p.indices),
    position: readAccessor(gltf, bin, p.attributes.POSITION),
    normal: readAccessor(gltf, bin, p.attributes.NORMAL),
    colour: readAccessor(gltf, bin, p.attributes.COLOR_0),
    grain: readAccessor(gltf, bin, p.attributes.TEXCOORD_0),
    wind: readAccessor(gltf, bin, p.attributes.TEXCOORD_1),
    material: gltf.materials[p.material],
  }));
  // (glTF counts the second texture axis from the top.)
  for (const p of parts) for (const uv of [p.grain, p.wind]) for (let i = 1; i < uv.length; i += 2) uv[i] = 1 - uv[i];
  const count = parts.reduce((n, p) => n + p.position.length / 3, 0);
  const out = {
    position: new Float32Array(count * 3), normal: new Float32Array(count * 3), color: new Float32Array(count * 3),
    aGrain: new Float32Array(count * 2), aWind: new Float32Array(count * 2),
    aMat: new Uint8Array(count * 2), aKind: new Uint8Array(count), aGlow: new Uint8Array(count),
  };
  const index = new Uint32Array(parts.reduce((n, p) => n + p.index.length, 0));
  let at = 0;
  let k = 0;
  for (const p of parts) {
    const n = p.position.length / 3;
    out.position.set(p.position, at * 3);
    out.normal.set(p.normal, at * 3);
    out.aGrain.set(p.grain, at * 2);
    out.aWind.set(p.wind, at * 2);
    const per = p.colour.length / n; // (with or without an alpha; whole numbers are shares of the largest)
    const most = p.colour instanceof Uint16Array ? 65535 : p.colour instanceof Uint8Array ? 255 : 1;
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out.color[(at + i) * 3 + c] = p.colour[i * per + c] / most;
    const { name, pbrMetallicRoughness: pbr } = p.material;
    const kind = Object.keys(KINDS).find((id) => name.startsWith(id));
    if (!kind) throw new Error(`the skiff has an unknown material, ${name}`);
    const glow = /__g(\d{3})/.exec(name);
    out.aKind.fill(KINDS[kind], at, at + n);
    out.aGlow.fill(glow ? Math.round(Number(glow[1]) * 2.55) : 0, at, at + n);
    for (let i = at; i < at + n; i++) {
      out.aMat[i * 2] = Math.round((pbr?.roughnessFactor ?? 1) * 255);
      out.aMat[i * 2 + 1] = Math.round((pbr?.metallicFactor ?? 1) * 255);
    }
    for (const v of p.index) index[k++] = v + at;
    at += n;
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  for (const name of ['position', 'normal', 'color']) geo.setAttribute(name, new THREE.BufferAttribute(out[name], 3));
  for (const name of ['aGrain', 'aWind']) geo.setAttribute(name, new THREE.BufferAttribute(out[name], 2));
  geo.setAttribute('aMat', new THREE.BufferAttribute(out.aMat, 2, true));
  geo.setAttribute('aGlow', new THREE.BufferAttribute(out.aGlow, 1, true));
  geo.setAttribute('aKind', new THREE.BufferAttribute(out.aKind, 1));
  return geo;
}

/** The overworld's model, with just what the figures' shader reads (glFigures.js). */
export function mapGeometry(from) {
  const geo = new THREE.BufferGeometry();
  geo.setIndex(from.index);
  for (const name of ['position', 'normal', 'color', 'aMat', 'aGlow']) geo.setAttribute(name, from.getAttribute(name));
  return geo;
}

async function load() {
  if (typeof process !== 'undefined' && process.versions?.node) {
    const { readFileSync } = await import('node:fs');
    return readSkiff(await gunzipGlb(readFileSync(URL_)));
  }
  const res = await fetch(URL_, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${res.status} for ${URL_}`);
  return readSkiff(await gunzipGlb(new Uint8Array(await res.arrayBuffer())));
}

/** Her meshes by name, or null if the file would not open. */
export const SKIFF = await load().catch((err) => {
  console.warn('Lantern Skiff: using the carved boat', err);
  return null;
});
if (SKIFF) supplyModel('coast:boat0', () => mapGeometry(SKIFF.get('skiffMap')));
