/**
 * Minimal zero-dependency glTF 2.0 binary (.glb) parser for Everwake's
 * Blender-authored low-poly figure models (assets/models/everwake-figures.glb).
 *
 * Extracts each named mesh into flat non-indexed arrays matching glKit.js's
 * BufferGeometry layout (`position`, `normal`, `color`, `aLeaf`, `aGlow`),
 * plus per-vertex dynamic tint roles (`0` static, `1` cloak, `2` cloak_dark,
 * `3` lantern) driven by Blender material names (`__cloak`, `__cloak_dark`,
 * `__lantern`, `__gNNN` for glow strength 0..1).
 */

const GLB_MAGIC = 0x46546c67; // 'glTF'
const CHUNK_JSON = 0x4e4f534a; // 'JSON'
const CHUNK_BIN = 0x004e4942; // 'BIN\0'

const TYPE_COUNTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/** Read a glTF accessor into a typed array (handles byteOffset & byteStride). */
function readAccessor(gltf, bin, accessorIdx) {
  const acc = gltf.accessors[accessorIdx];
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

/** Parse material color, glow (0..1), and dynamic role (0..3) from a glTF material. */
function materialMeta(mat) {
  const name = mat?.name ?? '';
  const base = mat?.pbrMetallicRoughness?.baseColorFactor ?? [0.7, 0.7, 0.7, 1];
  const gMatch = /__g(\d{3})/.exec(name);
  let glow = gMatch ? Math.min(1, Number(gMatch[1]) / 100) : 0;
  if (!gMatch && Array.isArray(mat?.emissiveFactor)) {
    glow = Math.min(1, Math.max(mat.emissiveFactor[0] ?? 0, mat.emissiveFactor[1] ?? 0, mat.emissiveFactor[2] ?? 0));
  }
  const role = name.includes('__cloak_dark') ? 2
    : name.includes('__cloak') ? 1
    : name.includes('__lantern') ? 3
    : 0;
  return { r: base[0], g: base[1], b: base[2], glow, role };
}

/**
 * Parse a glTF 2.0 `.glb` ArrayBuffer / Uint8Array into a map of named mesh payloads:
 * `Map<string, { pos: Float32Array, nor: Float32Array, col: Float32Array, leaf: Float32Array, glow: Float32Array, role: Uint8Array }>`.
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
    const colArr = [];
    const glowArr = [];
    const roleArr = [];

    for (const prim of mesh.primitives ?? []) {
      if (prim.attributes?.POSITION === undefined) continue;
      const positions = readAccessor(gltf, bin, prim.attributes.POSITION);
      const normals = prim.attributes.NORMAL !== undefined ? readAccessor(gltf, bin, prim.attributes.NORMAL) : null;
      const indices = prim.indices !== undefined ? readAccessor(gltf, bin, prim.indices) : null;
      const mat = prim.material !== undefined ? gltf.materials?.[prim.material] : null;
      const { r, g, b, glow, role } = materialMeta(mat);

      const vertCount = indices ? indices.length : positions.length / 3;
      for (let i = 0; i < vertCount; i++) {
        const vi = indices ? indices[i] : i;
        posArr.push(positions[vi * 3], positions[vi * 3 + 1], positions[vi * 3 + 2]);
        if (normals) norArr.push(normals[vi * 3], normals[vi * 3 + 1], normals[vi * 3 + 2]);
        else norArr.push(0, 1, 0);
        colArr.push(r, g, b);
        glowArr.push(glow);
        roleArr.push(role);
      }
    }

    const count = posArr.length / 3;
    if (count === 0) return;
    meshes.set(name, {
      pos: new Float32Array(posArr),
      nor: new Float32Array(norArr),
      col: new Float32Array(colArr),
      leaf: new Float32Array(count),
      glow: new Float32Array(glowArr),
      role: new Uint8Array(roleArr),
    });
  });

  return meshes;
}
