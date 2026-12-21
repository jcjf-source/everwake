/**
 * Packs the figures' file for the game: Blender's export (tools/blender/everwake-figures.raw.glb, about 17 MB of
 * floats) into assets/models/everwake-figures.glb.gz (about 4 MB), which is what a phone downloads.
 *
 * - Every float (the models' points and their poses' moves) becomes a whole number of steps, an int16:
 *   points in steps of 1/16384 (they also give the flat shading its normals), moves in steps of 1/2048. A figure is
 *   about a unit tall, so a step is a fraction of a pixel even drawn the height of a phone's screen.
 * - Each accessor is then written as glbLoader.js readPacked reads it (`EW_packed`): per component, differences from
 *   the value before, split into a plane of low bytes and a plane of high ones; sparse accessors are written in full.
 * - The whole file is gzipped (the browser's DecompressionStream opens it: glbLoader.js gunzipGlb), so it is small
 *   whether or not the host compresses what it serves.
 *
 * tools/blender/build_models.py runs this after each export. By hand: `npm run pack:figures`.
 * Usage: node tools/pack-figures.mjs [raw.glb] [out.glb.gz]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { readAccessor } from '../src/render/glbLoader.js';

/** Step sizes, in model units: the base shapes' points, and the poses' moves. */
export const POINT_STEP = 1 / 16384;
export const MOVE_STEP = 1 / 2048;

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const RAW = process.argv[2] ?? here('./blender/everwake-figures.raw.glb');
const OUT = process.argv[3] ?? here('../assets/models/everwake-figures.glb.gz');

/** The JSON and binary chunks of a `.glb`. */
function chunks(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error(`${RAW} is not a .glb`);
  let gltf = null, bin = null;
  for (let at = 12; at + 8 <= bytes.byteLength;) {
    const len = view.getUint32(at, true), type = view.getUint32(at + 4, true);
    const body = bytes.subarray(at + 8, at + 8 + len);
    if (type === 0x4e4f534a) gltf = JSON.parse(new TextDecoder().decode(body));
    else if (type === 0x004e4942) bin = body;
    at += 8 + len;
  }
  return { gltf, bin };
}

/** `values` (floats) as int16 steps, differenced per component and split into byte planes. */
function pack(values, numComp, step, what) {
  const count = values.length / numComp;
  const planes = new Uint8Array(values.length * 2);
  const n = values.length;
  for (let c = 0, j = 0; c < numComp; c++) {
    let prev = 0;
    for (let i = 0; i < count; i++, j++) {
      const q = Math.round(values[i * numComp + c] / step);
      if (q < -32768 || q > 32767) throw new Error(`${what}: ${values[i * numComp + c]} is too far out for steps of ${step}`);
      const d = (q - prev) & 0xffff;
      planes[j] = d & 0xff;
      planes[n + j] = d >> 8;
      prev = q;
    }
  }
  return planes;
}

const { gltf, bin } = chunks(new Uint8Array(readFileSync(RAW)));
const out = { ...gltf, accessors: [], bufferViews: [], buffers: [] };
const parts = [];
let size = 0;
/** Put `bytes` in the new binary chunk (4-byte aligned) and give the index of its buffer view. */
function view(bytes) {
  const pad = (4 - (size % 4)) % 4;
  if (pad) { parts.push(new Uint8Array(pad)); size += pad; }
  out.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: bytes.byteLength });
  parts.push(bytes);
  size += bytes.byteLength;
  return out.bufferViews.length - 1;
}

// Every accessor the meshes use, rewritten once (each is used by one primitive, but that is not assumed).
const done = new Map();
function rewrite(index, step, what) {
  if (done.has(index)) return done.get(index);
  const acc = gltf.accessors[index];
  const values = readAccessor(gltf, bin, index);
  let next;
  if (acc.componentType === 5126) {
    const numComp = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[acc.type];
    // (A model that reaches past two units, the skiff's masthead, takes coarser steps.)
    const far = values.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
    while (far / step > 32767) step *= 2;
    next = { bufferView: view(pack(values, numComp, step, what)), componentType: 5126, count: acc.count, type: acc.type, extensions: { EW_packed: { step } } };
  } else {
    next = { bufferView: view(new Uint8Array(values.buffer, values.byteOffset, values.byteLength)), componentType: acc.componentType, count: acc.count, type: acc.type };
  }
  out.accessors.push(next);
  done.set(index, out.accessors.length - 1);
  return out.accessors.length - 1;
}

out.meshes = gltf.meshes.map((mesh) => ({
  ...mesh,
  primitives: mesh.primitives.map((p) => {
    const attributes = {};
    for (const [name, index] of Object.entries(p.attributes)) attributes[name] = rewrite(index, name === 'POSITION' ? POINT_STEP : MOVE_STEP, `${mesh.name} ${name}`);
    return {
      ...p,
      attributes,
      ...(p.indices !== undefined ? { indices: rewrite(p.indices, 0, `${mesh.name} indices`) } : null),
      ...(p.targets ? { targets: p.targets.map((t, i) => Object.fromEntries(Object.entries(t).map(([name, index]) => [name, rewrite(index, MOVE_STEP, `${mesh.name} target ${i} ${name}`)]))) } : null),
    };
  }),
}));
out.buffers = [{ byteLength: size }];
out.extensionsUsed = [...new Set([...(gltf.extensionsUsed ?? []), 'EW_packed'])];
out.extensionsRequired = [...new Set([...(gltf.extensionsRequired ?? []), 'EW_packed'])];
delete out.asset?.extras;

// The new .glb: header, JSON chunk (padded with spaces), binary chunk (padded with zeros).
const json = new TextEncoder().encode(JSON.stringify(out));
const jsonLen = Math.ceil(json.byteLength / 4) * 4;
const binLen = Math.ceil(size / 4) * 4;
const glb = new Uint8Array(12 + 8 + jsonLen + 8 + binLen);
const dv = new DataView(glb.buffer);
dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, glb.byteLength, true);
dv.setUint32(12, jsonLen, true); dv.setUint32(16, 0x4e4f534a, true);
glb.fill(0x20, 20, 20 + jsonLen); glb.set(json, 20);
dv.setUint32(20 + jsonLen, binLen, true); dv.setUint32(24 + jsonLen, 0x004e4942, true);
let at = 28 + jsonLen;
for (const part of parts) { glb.set(part, at); at += part.byteLength; }

const gz = gzipSync(glb, { level: 9 });
writeFileSync(OUT, gz);
const mb = (x) => (x / 1048576).toFixed(2) + ' MB';
console.log(`Packed ${RAW} (${mb(bin.byteLength + 0)} of data) -> ${OUT}: ${mb(glb.byteLength)}, ${mb(gz.byteLength)} gzipped`);
