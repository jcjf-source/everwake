/**
 * Minimal zero-dependency glTF 2.0 binary (.glb) parser for Everwake's
 * Blender-authored low-poly figure models (assets/models/everwake-figures.glb.gz: gzipped, its floats packed
 * by tools/pack-figures.mjs; gunzipGlb opens it).
 *
 * Extracts each named mesh into flat non-indexed arrays matching glKit.js's
 * BufferGeometry layout (`position`, `normal`, `color`, `aLeaf`, `aGlow`),
 * plus per-vertex roles (`0` static, `1` cloak, `2` cloak_dark, `3` lantern:
 * these three are tinted; `4` lamp, the rest of the lantern, and `5` trim, the
 * cloth's edging: these two only move; `6` orbit, the Stair-warden's rune stones,
 * which circle its head; `7` shield, which it can let go of) driven by Blender material names
 * (`__cloak`, `__cloak_dark`, `__lantern`, `__lamp`, `__trim`, `__orbit`, `__shield`, and `__gNNN`
 * for glow strength 0..1).
 *
 * A mesh with morph targets (Blender shape keys: the Stair-warden's poses) also
 * gets `morphs`: `[{ name, delta }]`, each `delta` how far every vertex moves from
 * `pos` in that pose, laid out as `pos` is.
 */

const GLB_MAGIC = 0x46546c67; // 'glTF'
const CHUNK_JSON = 0x4e4f534a; // 'JSON'
const CHUNK_BIN = 0x004e4942; // 'BIN\0'

const TYPE_COUNTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/**
 * Read a glTF accessor into a typed array (handles byteOffset & byteStride). A sparse accessor
 * (Blender writes a morph target that moves few vertices as one) is filled in: zeros, or its
 * buffer view, with the values it lists set over them.
 */
export function readAccessor(gltf, bin, accessorIdx) {
  const acc = gltf.accessors[accessorIdx];
  if (acc.extensions?.EW_packed) return readPacked(gltf, bin, acc);
  if (acc.sparse) {
    const numComp = TYPE_COUNTS[acc.type];
    const out = acc.bufferView === undefined
      ? new Float32Array(acc.count * numComp)
      : readPlain(gltf, bin, { ...acc, sparse: undefined });
    const { count, indices, values } = acc.sparse;
    const at = readPlain(gltf, bin, { bufferView: indices.bufferView, byteOffset: indices.byteOffset, componentType: indices.componentType, count, type: 'SCALAR' });
    const to = readPlain(gltf, bin, { bufferView: values.bufferView, byteOffset: values.byteOffset, componentType: acc.componentType, count, type: acc.type });
    for (let i = 0; i < count; i++) for (let c = 0; c < numComp; c++) out[at[i] * numComp + c] = to[i * numComp + c];
    return out;
  }
  // (No buffer view at all: every value is 0, as for a morph target that moves none of a primitive's vertices.)
  if (acc.bufferView === undefined) return new Float32Array(acc.count * TYPE_COUNTS[acc.type]);
  return readPlain(gltf, bin, acc);
}

const ARRAYS = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array };

/** Read an accessor's own buffer view into a typed array. (glTF is little-endian, as every machine a browser runs on is.) */
function readPlain(gltf, bin, acc) {
  const bv = gltf.bufferViews[acc.bufferView];
  const numComp = TYPE_COUNTS[acc.type];
  if (!numComp) throw new Error(`unsupported glTF accessor type ${acc.type}`);
  const From = ARRAYS[acc.componentType];
  if (!From) throw new Error(`unsupported glTF componentType ${acc.componentType}`);
  const start = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const tight = numComp * From.BYTES_PER_ELEMENT;
  const stride = bv.byteStride ?? tight;
  // Packed one after another: the bytes as they are (a copy, so they need not be aligned in the file).
  if (stride === tight) return new From(bin.slice(start, start + acc.count * tight).buffer);
  const bytes = new Uint8Array(acc.count * tight);
  for (let i = 0; i < acc.count; i++) bytes.set(bin.subarray(start + i * stride, start + i * stride + tight), i * tight);
  return new From(bytes.buffer);
}

/**
 * A float accessor as tools/pack-figures.mjs writes it (`EW_packed: { step }`): each value a whole number of
 * `step`s, kept as an int16; each component's run (all the x's, then the y's, then the z's) as differences from the
 * value before; and those int16s as two planes, all the low bytes and then all the high ones. Neighbouring
 * vertices lie close together, so the differences are small and their high bytes nearly all alike: that is what
 * lets gzip take the file to a quarter of its float size.
 */
function readPacked(gltf, bin, acc) {
  const { step } = acc.extensions.EW_packed;
  const numComp = TYPE_COUNTS[acc.type];
  const n = acc.count * numComp;
  const bv = gltf.bufferViews[acc.bufferView];
  const start = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const lo = bin.subarray(start, start + n);
  const hi = bin.subarray(start + n, start + 2 * n);
  const out = new Float32Array(n);
  for (let c = 0, j = 0; c < numComp; c++) {
    let q = 0;
    for (let i = 0; i < acc.count; i++, j++) {
      q = ((q + (lo[j] | (hi[j] << 8))) << 16) >> 16; // (int16 arithmetic, wrapping as the packer's did)
      out[i * numComp + c] = q * step;
    }
  }
  return out;
}

/**
 * The figures' file as it is served is gzipped (tools/pack-figures.mjs): its bytes as a plain `.glb`. Bytes that are
 * not gzip are given back as they are (a host that serves `.gz` with `Content-Encoding: gzip` has the browser undo it).
 * @param {Uint8Array} bytes
 * @returns {Promise<Uint8Array>}
 */
export async function gunzipGlb(bytes) {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  if (typeof process !== 'undefined' && process.versions?.node) {
    const { gunzipSync } = await import('node:zlib');
    return new Uint8Array(gunzipSync(bytes));
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Parse material color, roughness, metallic, glow (0..1), and role (0..6) from a glTF material. */
function materialMeta(mat) {
  const name = mat?.name ?? '';
  const pbr = mat?.pbrMetallicRoughness;
  const base = pbr?.baseColorFactor ?? [0.7, 0.7, 0.7, 1];
  const roughness = pbr?.roughnessFactor ?? 0.82;
  const metallic = pbr?.metallicFactor ?? 0;
  const gMatch = /__g(\d{3})/.exec(name);
  let glow = gMatch ? Math.min(1, Number(gMatch[1]) / 100) : 0;
  if (!gMatch && Array.isArray(mat?.emissiveFactor)) {
    glow = Math.min(1, Math.max(mat.emissiveFactor[0] ?? 0, mat.emissiveFactor[1] ?? 0, mat.emissiveFactor[2] ?? 0));
  }
  const role = name.includes('__cloak_dark') ? 2
    : name.includes('__cloak') ? 1
    : name.includes('__lantern') ? 3
    : name.includes('__lamp') ? 4
    : name.includes('__trim') ? 5
    : name.includes('__orbit') ? 6
    : name.includes('__shield') ? 7
    : 0;
  return { r: base[0], g: base[1], b: base[2], roughness, metallic, glow, role };
}

const u8 = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));

/** Compute flat face normals for non-indexed triangle positions when the GLB omits NORMAL accessors. */
function computeFlatNormals(pos) {
  const nor = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 9) {
    const ax = pos[i], ay = pos[i + 1], az = pos[i + 2];
    const ux = pos[i + 3] - ax, uy = pos[i + 4] - ay, uz = pos[i + 5] - az;
    const vx = pos[i + 6] - ax, vy = pos[i + 7] - ay, vz = pos[i + 8] - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-8) { nx /= len; ny /= len; nz /= len; } else { nx = 0; ny = 1; nz = 0; }
    nor[i] = nx; nor[i + 1] = ny; nor[i + 2] = nz;
    nor[i + 3] = nx; nor[i + 4] = ny; nor[i + 5] = nz;
    nor[i + 6] = nx; nor[i + 7] = ny; nor[i + 8] = nz;
  }
  return nor;
}

/** The JSON and the binary chunk of a `.glb`. */
export function glbChunks(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 20 || view.getUint32(0, true) !== GLB_MAGIC) {
    throw new Error('not a valid GLB file');
  }
  const version = view.getUint32(4, true);
  if (version !== 2) throw new Error(`unsupported glTF version ${version}`);

  let offset = 12;
  let gltf = null;
  let bin = null;
  while (offset + 8 <= bytes.byteLength) {
    const chunkLen = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    offset += 8;
    const chunk = bytes.subarray(offset, offset + chunkLen);
    if (chunkType === CHUNK_JSON) gltf = JSON.parse(new TextDecoder('utf-8').decode(chunk));
    else if (chunkType === CHUNK_BIN) bin = new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength); // (a plain view: Node's Buffer has a `slice` of its own, which does not copy)
    offset += chunkLen;
  }
  if (!gltf || !bin) throw new Error('GLB is missing JSON or BIN chunk');
  return { gltf, bin };
}

/**
 * Open a glTF 2.0 `.glb` ArrayBuffer / Uint8Array: its named meshes, each read only when it is first asked for
 * (`get`) and then kept. The figures' file holds 88 models and a game draws a dozen or two at a time; reading them
 * all before the first frame held a phone for seconds. `get` gives
 * `{ pos: Float32Array, nor: Float32Array, col: Uint8Array, mat: Uint8Array, glow: Uint8Array, role: Uint8Array, shade: Float32Array, morphs?: Array<{ name: string, delta: Float32Array }> }`, or undefined.
 * @param {ArrayBuffer | Uint8Array} input
 * @returns {{ names: string[], has: (name: string) => boolean, get: (name: string) => object | undefined }}
 */
export function openGlb(input) {
  const { gltf, bin } = glbChunks(input);

  const nodeNameForMesh = new Map();
  for (const node of gltf.nodes ?? []) {
    if (node.mesh !== undefined && node.name && !nodeNameForMesh.has(node.mesh)) {
      nodeNameForMesh.set(node.mesh, node.name);
    }
  }
  const named = new Map();
  (gltf.meshes ?? []).forEach((mesh, i) => {
    const name = mesh.name || nodeNameForMesh.get(i);
    if (name && (mesh.primitives ?? []).some((p) => countOf(gltf, p) > 0)) named.set(name, mesh);
  });

  const read = new Map();
  return {
    names: [...named.keys()],
    has: (name) => named.has(name),
    get(name) {
      if (!read.has(name) && named.has(name)) read.set(name, readMesh(gltf, bin, named.get(name)));
      return read.get(name);
    },
  };
}

/** Every mesh of a `.glb` (openGlb), read at once, by name. */
export function parseGlb(input) {
  const glb = openGlb(input);
  return new Map(glb.names.map((name) => [name, glb.get(name)]));
}

/** How many vertices a primitive is drawn with, its triangles laid out one after another. */
function countOf(gltf, prim) {
  if (prim.attributes?.POSITION === undefined) return 0;
  return gltf.accessors[prim.indices ?? prim.attributes.POSITION].count;
}

/** One mesh as flat arrays, its primitives one after another. */
function readMesh(gltf, bin, mesh) {
  const prims = (mesh.primitives ?? []).filter((p) => p.attributes?.POSITION !== undefined);
  const count = prims.reduce((n, p) => n + countOf(gltf, p), 0);
  // Morph targets: one array of moves for each, laid out as the positions are.
  const targetNames = mesh.extras?.targetNames ?? [];
  const targetCount = Math.max(0, ...(mesh.primitives ?? []).map((p) => p.targets?.length ?? 0));
  const hasNormals = prims.every((p) => p.attributes.NORMAL !== undefined);
  const pos = new Float32Array(count * 3);
  const mat = new Uint8Array(count * 2);
  const glow = new Uint8Array(count);
  const role = new Uint8Array(count);
  const morphs = Array.from({ length: targetCount }, (_, t) => ({ name: targetNames[t] ?? `target${t}`, delta: new Float32Array(count * 3) }));
  let nor = hasNormals ? new Float32Array(count * 3) : null;
  const spans = []; // the colour of each primitive, and where its vertices end

  let at = 0;
  for (const prim of prims) {
    const n = countOf(gltf, prim);
    const indices = prim.indices !== undefined ? readAccessor(gltf, bin, prim.indices) : null;
    const lay = (out, accessor) => {
      const from = readAccessor(gltf, bin, accessor);
      if (!indices) { out.set(from, at * 3); return; }
      for (let i = 0, o = at * 3; i < n; i++, o += 3) {
        const v = indices[i] * 3;
        out[o] = from[v];
        out[o + 1] = from[v + 1];
        out[o + 2] = from[v + 2];
      }
    };
    lay(pos, prim.attributes.POSITION);
    if (hasNormals) lay(nor, prim.attributes.NORMAL);
    morphs.forEach((m, t) => { if (prim.targets?.[t]?.POSITION !== undefined) lay(m.delta, prim.targets[t].POSITION); });
    const meta = materialMeta(prim.material !== undefined ? gltf.materials?.[prim.material] : null);
    const [rough, metal] = [u8(meta.roughness), u8(meta.metallic)];
    for (let i = at; i < at + n; i++) {
      mat[i * 2] = rough;
      mat[i * 2 + 1] = metal;
    }
    glow.fill(u8(meta.glow), at, at + n);
    role.fill(meta.role, at, at + n);
    at += n;
    spans.push({ end: at, r: meta.r, g: meta.g, b: meta.b });
  }
  nor ??= computeFlatNormals(pos);

  // Subtle ground-contact AO and sky-hemisphere shading baked into vertex colors (zero runtime cost).
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 1; i < pos.length; i += 3) {
    if (pos[i] < minY) minY = pos[i];
    if (pos[i] > maxY) maxY = pos[i];
  }
  const spanY = Math.max(0.08, maxY - minY);
  const col = new Uint8Array(count * 3);
  const shade = new Float32Array(count);
  let i = 0;
  for (const { end, r, g, b } of spans) for (; i < end; i++) {
    let s = 1;
    if (glow[i] < 64) {
      const h = Math.max(0, Math.min(1, (pos[i * 3 + 1] - minY) / spanY));
      const t = Math.min(1, h / 0.28);
      const ground = 0.84 + 0.16 * (t * t * (3 - 2 * t));
      const up = Math.max(0, Math.min(1, nor[i * 3 + 1] * 0.5 + 0.5));
      const sky = 0.88 + 0.12 * up;
      s = ground * sky * (0.95 + 0.09 * h);
    }
    shade[i] = s;
    col[i * 3] = u8(r * s);
    col[i * 3 + 1] = u8(g * s);
    col[i * 3 + 2] = u8(b * s);
  }
  return { pos, nor, col, mat, glow, role, shade, ...(targetCount > 0 ? { morphs } : null) };
}
