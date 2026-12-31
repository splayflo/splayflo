import { deflateSync } from "node:zlib";
import { PNG_SIGNATURE, pngChunk } from "@/utils/pngChunk";

// A 2 × 1 RGBA texture. The first byte of the row selects PNG filter zero.
const red = [255, 0, 0, 255];
const row = Uint8Array.of(0, ...red, ...red);
const header = Uint8Array.of(0, 0, 0, 2, 0, 0, 0, 1, 8, 6, 0, 0, 0);
const png = Buffer.concat([
  PNG_SIGNATURE,
  pngChunk("IHDR", header),
  pngChunk("IDAT", deflateSync(row)),
  pngChunk("IEND", new Uint8Array(0)),
]);

const geometry = new Float32Array([
  -0.8, -0.6, 0, 0.8, -0.6, 0, 0.8, 0.6, 0, -0.8, 0.6, 0, 0, 0, 1, 0, 1, 1, 0,
  1,
]);
const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);
const geometryLength = geometry.byteLength + indices.byteLength;

/** Two separate meshes, actual UV geometry, and an embedded base-color texture. */
export function writeMockMeshyGlb(
  textured: boolean,
  edit?: (gltf: Record<string, unknown>, bin: Uint8Array) => void
): Uint8Array<ArrayBuffer> {
  const size = geometryLength + (textured ? png.length : 0);
  const bin = new Uint8Array(Math.ceil(size / 4) * 4);
  bin.set(new Uint8Array(geometry.buffer));
  bin.set(new Uint8Array(indices.buffer), geometry.byteLength);
  if (textured) {
    bin.set(png, geometryLength);
  }
  const primitive = {
    attributes: { POSITION: 0, ...(textured ? { TEXCOORD_0: 1 } : {}) },
    indices: 2,
    ...(textured ? { material: 0 } : {}),
  };
  const root = {
    asset: { version: "2.0", generator: "splayflo Meshy fixture" },
    scene: 0,
    scenes: [{ nodes: [0, 1] }],
    nodes: [
      { mesh: 0, translation: [-0.85, 0, 0] },
      { mesh: 1, translation: [0.85, 0, -0.1] },
    ],
    meshes: [{ primitives: [primitive] }, { primitives: [primitive] }],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 4,
        type: "VEC3",
        min: [-0.8, -0.6, 0],
        max: [0.8, 0.6, 0],
      },
      { bufferView: 1, componentType: 5126, count: 4, type: "VEC2" },
      { bufferView: 2, componentType: 5123, count: 6, type: "SCALAR" },
    ],
    bufferViews: [
      { buffer: 0, byteLength: 48, target: 34_962 },
      { buffer: 0, byteOffset: 48, byteLength: 32, target: 34_962 },
      {
        buffer: 0,
        byteOffset: geometry.byteLength,
        byteLength: indices.byteLength,
        target: 34_963,
      },
      ...(textured
        ? [{ buffer: 0, byteOffset: geometryLength, byteLength: png.length }]
        : []),
    ],
    buffers: [{ byteLength: size }],
    ...(textured
      ? {
          materials: [
            {
              pbrMetallicRoughness: {
                baseColorTexture: { index: 0 },
                metallicFactor: 0,
                roughnessFactor: 1,
              },
            },
          ],
          textures: [{ source: 0 }],
          images: [{ bufferView: 3, mimeType: "image/png" }],
        }
      : {}),
  };
  edit?.(root, bin);
  const json = new TextEncoder().encode(JSON.stringify(root));
  const jsonSize = Math.ceil(json.length / 4) * 4;
  const glb = new Uint8Array(28 + jsonSize + bin.length);
  const view = new DataView(glb.buffer);
  view.setUint32(0, 0x46_54_6c_67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, glb.length, true);
  view.setUint32(12, jsonSize, true);
  view.setUint32(16, 0x4e_4f_53_4a, true);
  glb.fill(0x20, 20, 20 + jsonSize);
  glb.set(json, 20);
  view.setUint32(20 + jsonSize, bin.length, true);
  view.setUint32(24 + jsonSize, 0x00_4e_49_42, true);
  glb.set(bin, 28 + jsonSize);
  return glb;
}
