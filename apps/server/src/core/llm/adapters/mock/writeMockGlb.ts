const GLB_MAGIC = 0x46_54_6c_67;
const CHUNK_JSON = 0x4e_4f_53_4a;
const CHUNK_BIN = 0x00_4e_49_42;
const FLOAT = 5126;
const UNSIGNED_BYTE = 5121;
const UNSIGNED_INT = 5125;
const ARRAY_BUFFER = 34_962;
const ELEMENT_ARRAY_BUFFER = 34_963;

export type MockMesh = {
  /** x, y, z per vertex. */
  positions: Float32Array;
  /** r, g, b, a bytes per vertex. */
  colors: Uint8Array;
  indices: Uint32Array;
};

const padTo4 = (length: number): number => Math.ceil(length / 4) * 4;

function boundsOf(positions: Float32Array): { min: number[]; max: number[] } {
  const min = [
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
  ];
  const max = [
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ];
  for (let i = 0; i < positions.length; i += 3) {
    for (let axis = 0; axis < 3; axis += 1) {
      const value = positions[i + axis] ?? 0;
      min[axis] = Math.min(min[axis] ?? value, value);
      max[axis] = Math.max(max[axis] ?? value, value);
    }
  }
  return { min, max };
}

/**
 * A glTF 2.0 binary of one mesh the way fal's SAM answers: one primitive with
 * POSITION (and its min and max), COLOR_0 as normalized RGBA bytes and an
 * index accessor; no material, no extension. The JSON chunk is padded with
 * spaces and the binary chunk with zeros, each to four bytes.
 */
export function writeMockGlb(mesh: MockMesh): Uint8Array {
  const indexBytes = mesh.indices.byteLength;
  const positionBytes = mesh.positions.byteLength;
  const colorBytes = mesh.colors.byteLength;
  const indexAt = 0;
  const positionAt = padTo4(indexAt + indexBytes);
  const colorAt = padTo4(positionAt + positionBytes);
  const binLength = padTo4(colorAt + colorBytes);
  const vertices = mesh.positions.length / 3;
  const { min, max } = boundsOf(mesh.positions);

  const json = JSON.stringify({
    asset: { version: "2.0", generator: "splayflo mock" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [
      { primitives: [{ attributes: { POSITION: 0, COLOR_0: 1 }, indices: 2 }] },
    ],
    accessors: [
      {
        bufferView: 1,
        componentType: FLOAT,
        count: vertices,
        type: "VEC3",
        min,
        max,
      },
      {
        bufferView: 2,
        componentType: UNSIGNED_BYTE,
        normalized: true,
        count: vertices,
        type: "VEC4",
      },
      {
        bufferView: 0,
        componentType: UNSIGNED_INT,
        count: mesh.indices.length,
        type: "SCALAR",
      },
    ],
    bufferViews: [
      {
        buffer: 0,
        byteOffset: indexAt,
        byteLength: indexBytes,
        target: ELEMENT_ARRAY_BUFFER,
      },
      {
        buffer: 0,
        byteOffset: positionAt,
        byteLength: positionBytes,
        target: ARRAY_BUFFER,
      },
      {
        buffer: 0,
        byteOffset: colorAt,
        byteLength: colorBytes,
        target: ARRAY_BUFFER,
      },
    ],
    buffers: [{ byteLength: binLength }],
  });
  const jsonBytes = new TextEncoder().encode(json);
  const jsonLength = padTo4(jsonBytes.byteLength);

  const total = 12 + 8 + jsonLength + 8 + binLength;
  const glb = new Uint8Array(total);
  const view = new DataView(glb.buffer);
  view.setUint32(0, GLB_MAGIC, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, CHUNK_JSON, true);
  glb.fill(0x20, 20, 20 + jsonLength);
  glb.set(jsonBytes, 20);
  const binChunkAt = 20 + jsonLength;
  view.setUint32(binChunkAt, binLength, true);
  view.setUint32(binChunkAt + 4, CHUNK_BIN, true);
  const binAt = binChunkAt + 8;
  glb.set(
    new Uint8Array(mesh.indices.buffer, mesh.indices.byteOffset, indexBytes),
    binAt + indexAt
  );
  glb.set(
    new Uint8Array(
      mesh.positions.buffer,
      mesh.positions.byteOffset,
      positionBytes
    ),
    binAt + positionAt
  );
  glb.set(mesh.colors, binAt + colorAt);
  return glb;
}
