/**
 * Minimal zero-dependency glTF 2.0 binary (.glb) parser for Everwake's
 * Blender-authored low-poly figure models (assets/models/everwake-figures.glb).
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
function readAccessor(gltf, bin, accessorIdx) {
  const acc = gltf.accessors[accessorIdx];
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

/** Read an accessor's own buffer view into a typed array. */
function readPlain(gltf, bin, acc) {
  const bv = gltf.bufferViews[acc.bufferView];
  const numComp = TYPE_COUNTS[acc.type];
  if (!numComp) throw new Error(`unsupported glTF accessor type ${acc.type}`);
  const baseOffset = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const count = acc.count;

  const compSize = acc.componentType === 5126 || acc.componentType === 5125 ? 4
    : acc.componentType === 5123 || acc.componentType === 5122 ? 2 : 1;
  const stride = bv.byteStride ?? (numComp * compSize);
  const view = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);

  if (acc.componentType === 5126) {
    const out = new Float32Array(count * numComp);
    for (let i = 0; i < count; i++) {
      const off = baseOffset + i * stride;
      for (let c = 0; c < numComp; c++) out[i * numComp + c] = view.getFloat32(off + c * 4, true);
    }
    return out;
  }
  if (acc.componentType === 5125) {
    const out = new Uint32Array(count * numComp);
    for (let i = 0; i < count; i++) {
      const off = baseOffset + i * stride;
      for (let c = 0; c < numComp; c++) out[i * numComp + c] = view.getUint32(off + c * 4, true);
    }
    return out;
  }
  if (acc.componentType === 5123) {
    const out = new Uint16Array(count * numComp);
    for (let i = 0; i < count; i++) {
      const off = baseOffset + i * stride;
      for (let c = 0; c < numComp; c++) out[i * numComp + c] = view.getUint16(off + c * 2, true);
    }
    return out;
  }
  if (acc.componentType === 5121) {
    const out = new Uint8Array(count * numComp);
    for (let i = 0; i < count; i++) {
      const off = baseOffset + i * stride;
      for (let c = 0; c < numComp; c++) out[i * numComp + c] = view.getUint8(off + c);
    }
    return out;
  }
  throw new Error(`unsupported glTF componentType ${acc.componentType}`);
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

/**
 * Parse a glTF 2.0 `.glb` ArrayBuffer / Uint8Array into a map of named mesh payloads:
 * `Map<string, { pos: Float32Array, nor: Float32Array, col: Float32Array, leaf: Float32Array, glow: Float32Array, role: Uint8Array, morphs?: Array<{ name: string, delta: Float32Array }> }>`.
 * @param {ArrayBuffer | Uint8Array} input
 */
export function parseGlb(input) {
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
    const slice = bytes.subarray(offset, offset + chunkLen);
    if (chunkType === CHUNK_JSON) gltf = JSON.parse(new TextDecoder('utf-8').decode(slice));
    else if (chunkType === CHUNK_BIN) bin = slice;
    offset += chunkLen;
  }
  if (!gltf || !bin) throw new Error('GLB is missing JSON or BIN chunk');

  const meshes = new Map();
  const nodeNameForMesh = new Map();
  for (const node of gltf.nodes ?? []) {
    if (node.mesh !== undefined && node.name && !nodeNameForMesh.has(node.mesh)) {
      nodeNameForMesh.set(node.mesh, node.name);
    }
  }

  (gltf.meshes ?? []).forEach((mesh, meshIdx) => {
    const name = mesh.name || nodeNameForMesh.get(meshIdx);
    if (!name) return;

    const posArr = [];
    const norArr = [];
    const rawCol = [];
    const matArr = [];
    const glowArr = [];
    const roleArr = [];
    // Morph targets: one array of moves for each, laid out as the positions are.
    const targetNames = mesh.extras?.targetNames ?? [];
    const targetCount = Math.max(0, ...(mesh.primitives ?? []).map((p) => p.targets?.length ?? 0));
    const morphArr = Array.from({ length: targetCount }, () => []);
    let hasNormals = true;

    for (const prim of mesh.primitives ?? []) {
      if (prim.attributes?.POSITION === undefined) continue;
      const positions = readAccessor(gltf, bin, prim.attributes.POSITION);
      const normals = prim.attributes.NORMAL !== undefined ? readAccessor(gltf, bin, prim.attributes.NORMAL) : null;
      if (!normals) hasNormals = false;
      const indices = prim.indices !== undefined ? readAccessor(gltf, bin, prim.indices) : null;
      const mat = prim.material !== undefined ? gltf.materials?.[prim.material] : null;
      const { r, g, b, roughness, metallic, glow, role } = materialMeta(mat);
      const moves = morphArr.map((_, t) => (prim.targets?.[t]?.POSITION !== undefined ? readAccessor(gltf, bin, prim.targets[t].POSITION) : null));
      const rU8 = u8(roughness);
      const mU8 = u8(metallic);
      const gU8 = u8(glow);

      const vertCount = indices ? indices.length : positions.length / 3;
      for (let i = 0; i < vertCount; i++) {
        const vi = indices ? indices[i] : i;
        posArr.push(positions[vi * 3], positions[vi * 3 + 1], positions[vi * 3 + 2]);
        if (normals) norArr.push(normals[vi * 3], normals[vi * 3 + 1], normals[vi * 3 + 2]);
        rawCol.push(r, g, b);
        matArr.push(rU8, mU8);
        glowArr.push(gU8);
        roleArr.push(role);
        for (let t = 0; t < targetCount; t++) {
          const mv = moves[t];
          if (mv) morphArr[t].push(mv[vi * 3], mv[vi * 3 + 1], mv[vi * 3 + 2]);
          else morphArr[t].push(0, 0, 0);
        }
      }
    }

    const count = posArr.length / 3;
    if (count === 0) return;
    const pos = new Float32Array(posArr);
    const nor = hasNormals ? new Float32Array(norArr) : computeFlatNormals(pos);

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
    for (let i = 0; i < count; i++) {
      let s = 1;
      if (glowArr[i] < 64) {
        const h = Math.max(0, Math.min(1, (pos[i * 3 + 1] - minY) / spanY));
        const t = Math.min(1, h / 0.28);
        const ground = 0.84 + 0.16 * (t * t * (3 - 2 * t));
        const up = Math.max(0, Math.min(1, nor[i * 3 + 1] * 0.5 + 0.5));
        const sky = 0.88 + 0.12 * up;
        s = ground * sky * (0.95 + 0.09 * h);
      }
      shade[i] = s;
      col[i * 3] = u8(rawCol[i * 3] * s);
      col[i * 3 + 1] = u8(rawCol[i * 3 + 1] * s);
      col[i * 3 + 2] = u8(rawCol[i * 3 + 2] * s);
    }

    meshes.set(name, {
      pos,
      nor,
      col,
      mat: new Uint8Array(matArr),
      glow: new Uint8Array(glowArr),
      role: new Uint8Array(roleArr),
      shade,
      ...(targetCount > 0 ? { morphs: morphArr.map((delta, t) => ({ name: targetNames[t] ?? `target${t}`, delta: new Float32Array(delta) })) } : null),
    });
  });

  return meshes;
}
