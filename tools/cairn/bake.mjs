import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { points, shades, pieces, unit, cross, plus, cos, sin } from './clay.mjs';

/**
 * A one-time hemisphere bake. Rasterise the miniature from evenly spaced
 * directions, then test each vertex against those depth images. This gives
 * contact shadows under roof tiles and where rocks meet without a live
 * screen-space pass. Moving parts and optional projects never cast into it.
 */
const sun = unit([-.65, 1, .58]);
function bake(samples = 56) {
  const n = points.length, size = 1024, density = size / 21;
  const occluders = [];
  for (const [name, idx] of pieces) {
    if (!/^(build:|tool:|rune:|lamp:|look:|gear:|heart|flame)/.test(name))
      for (const i of idx) occluders.push(i);
  }
  const indices = new Uint32Array(occluders);
  const X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
  const depth = new Float32Array(size * size);
  const sky = new Float32Array(n), light = new Float32Array(n);
  function cast(dir, output) {
    const right = unit(cross([0, 1, 0], dir)), top = cross(dir, right);
    for (let i = 0; i < n; i++) {
      const p = points[i], x = p[0], y = p[1], z = p[2];
      X[i] = (x * right[0] + z * right[2]) * density + size / 2;
      Y[i] = (x * top[0] + y * top[1] + z * top[2]) * density + size / 2;
      Z[i] = x * dir[0] + y * dir[1] + z * dir[2];
    }
    depth.fill(-100);
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i], b = indices[i + 1], c = indices[i + 2];
      const x = X[a], y = Y[a], z = Z[a];
      const x1 = Math.ceil(Math.min(x, X[b], X[c])), x2 = Math.floor(Math.max(x, X[b], X[c]));
      if (x1 > x2) continue;
      const y1 = Math.ceil(Math.min(y, Y[b], Y[c])), y2 = Math.floor(Math.max(y, Y[b], Y[c]));
      if (y1 > y2) continue;
      const bx = X[b] - x, by = Y[b] - y, cx = X[c] - x, cy = Y[c] - y;
      const den = bx * cy - by * cx;
      if (Math.abs(den) < .00001) continue;
      const du = cy / den, dv = -by / den, dz = Z[b] - z, ez = Z[c] - z;
      for (let t = y1; t <= y2; t++) {
        let u = (x1 - x) * du - (t - y) * cx / den;
        let v = (x1 - x) * dv + (t - y) * bx / den;
        for (let k = t * size + x1, end = t * size + x2; k <= end; k++, u += du, v += dv) {
          if (u < 0 || v < 0 || u + v > 1) continue;
          const h = z + u * dz + v * ez;
          if (h > depth[k]) depth[k] = h;
        }
      }
    }
    for (let i = 0; i < n; i++) {
      const k = Math.round(X[i]) + size * Math.round(Y[i]);
      const gap = depth[k] - Z[i];
      const bias = shades[i][3] === 1 ? .042 : .028;
      if (gap < bias) output[i] += 1;
      else if (output === sky && gap > 1.2) output[i] += Math.min(.22, .08 * (gap - 1.2));
    }
  }
  const directSamples = samples > 8 ? 11 : 1;
  for (let i = 0; i < samples; i++) {
    const a = i * 2.39996323, t = (i + .5) / samples, h = Math.sqrt(1 - t * t);
    cast([cos(a) * h, t, sin(a) * h], sky);
  }
  for (let i = 0; i < directSamples; i++) {
    const a = i * 2.39996323, k = .135 * Math.sqrt(i / directSamples);
    cast(unit(plus(sun, [k * cos(a), 0, k * sin(a)])), light);
  }
  return shades.map(([, , , mat, cut], i) => [
    samples ? Math.round(255 * sky[i] / samples) : 200,
    Math.round(255 * light[i] / directSamples), mat, cut,
  ]);
}

/** Standard GLB. Positions use KHR_mesh_quantization at 1/2048 metre.
 * The game reads the indexed buffers directly. An ordinary glTF viewer
 * can still inspect the geometry and base colours without the game. */
function writeModel(path, shade) {
  const doc = {
    asset: { version: '2.0', generator: 'Everwake / tools/cairn/build.mjs' },
    extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'],
    scenes: [{ nodes: [] }], scene: 0, nodes: [], meshes: [], bufferViews: [], accessors: [],
    materials: [{ pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: .91 }, doubleSided: true }],
  };
  const data = [];
  let offset = 0, tris = 0, total = 0;
  function attribute(values, componentType, type, count, extra = {}) {
    const view = doc.bufferViews.length;
    const bytes = Buffer.from(values.buffer, values.byteOffset, values.byteLength);
    doc.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target: type === 'SCALAR' ? 34963 : 34962, ...(type === 'VEC3' ? { byteStride: 8 } : {}) });
    doc.accessors.push({ bufferView: view, componentType, type, count, ...extra });
    const pad = Buffer.alloc((4 - bytes.length % 4) % 4);
    data.push(bytes, pad);
    offset += bytes.length + pad.length;
    return doc.accessors.length - 1;
  }
  for (const [name, ids] of pieces) {
    if (!ids.length) continue;
    const map = new Map();
    const remapped = ids.map(id => {
      if (!map.has(id)) map.set(id, map.size);
      return map.get(id);
    });
    const n = map.size;
    const pos = new Int16Array(4 * n), colors = new Uint8Array(4 * n), bake = new Uint8Array(4 * n);
    const lo = [Infinity, Infinity, Infinity], hi = lo.map(x => -x);
    for (const [id, j] of map) {
      for (let k = 0; k < 3; k++) {
        const value = Math.round(points[id][k] * 2048);
        if (!Number.isFinite(value) || Math.abs(value) > 32767) throw Error(`${name} position out of range ${points[id]}`);
        pos[4 * j + k] = value;
        lo[k] = Math.min(lo[k], value);
        hi[k] = Math.max(hi[k], value);
        colors[4 * j + k] = Math.round(Math.pow(shades[id][k] / 255, 2.2) * 255);
      }
      colors[4 * j + 3] = 255;
      bake.set(shade[id], j * 4);
    }
    const attributes = {
      POSITION: attribute(pos, 5122, 'VEC3', n, { min: lo, max: hi }),
      COLOR_0: attribute(colors, 5121, 'VEC4', n, { normalized: true }),
      _BAKE: attribute(bake, 5121, 'VEC4', n, { normalized: true }),
    };
    const indices = n > 65535 ? attribute(new Uint32Array(remapped), 5125, 'SCALAR', ids.length)
      : attribute(new Uint16Array(remapped), 5123, 'SCALAR', ids.length);
    doc.scenes[0].nodes.push(doc.nodes.length);
    doc.nodes.push({ name, mesh: doc.meshes.length, scale: Array(3).fill(1 / 2048) });
    doc.meshes.push({ name, primitives: [{ attributes, indices, material: 0 }] });
    tris += ids.length / 3;
    total += n;
  }
  doc.buffers = [{ byteLength: offset }];
  const json = Buffer.from(JSON.stringify(doc));
  const meta = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
  const header = Buffer.alloc(20), bin = Buffer.alloc(8);
  header.write('glTF');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + meta.length + offset, 8);
  header.writeUInt32LE(meta.length, 12);
  header.write('JSON', 16);
  bin.writeUInt32LE(offset, 0);
  bin.write('BIN\0', 4);
  writeFileSync(path, gzipSync(Buffer.concat([header, meta, bin, ...data]), { level: 9 }));
  console.log(`${doc.nodes.length} parts, ${total} vertices, ${tris} triangles, ${(offset / 1e6).toFixed(2)} MB`);
}

export { bake, writeModel };
