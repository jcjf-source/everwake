// The GLB only has POSITION, COLOR_0, _BAKE and an index per mesh. Keep the
// compact colour and lighting buffers intact and unpack positions once for
// Three's bounds and triangle picking. See tools/cairn/bake.mjs.
function readCairn(bytes) {
  const file = new DataView(bytes);
  if (file.byteLength < 28 || file.getUint32(0, true) !== 0x46546c67 ||
    file.getUint32(4, true) !== 2 || file.getUint32(8, true) !== file.byteLength ||
    file.getUint32(16, true) !== 0x4e4f534a) throw Error('Invalid Cairn model');
  const length = file.getUint32(12, true);
  if (length + 28 > file.byteLength || file.getUint32(24 + length, true) !== 0x004e4942 ||
    file.getUint32(20 + length, true) !== file.byteLength - 28 - length) throw Error('Invalid Cairn data');
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, length)));
  if (!doc.nodes?.length) throw Error('Empty Cairn model');
  const array = index => {
    const a = doc.accessors[index], v = doc.bufferViews[a.bufferView];
    const Type = { 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array }[a.componentType];
    return new Type(bytes, 28 + length + v.byteOffset, v.byteLength / Type.BYTES_PER_ELEMENT);
  };
  return doc.nodes.map(node => {
    const { attributes, indices } = doc.meshes[node.mesh].primitives[0];
    const packed = array(attributes.POSITION);
    const pos = new Float32Array(packed.length / 4 * 3);
    for (let i = 0, j = 0; i < packed.length; i += 4) {
      for (let k = 0; k < 3; k++) pos[j++] = packed[i + k] * node.scale[k];
    }
    return { name: node.name, pos, index: array(indices), pigment: array(attributes.COLOR_0), bake: array(attributes._BAKE) };
  });
}

export { readCairn };
