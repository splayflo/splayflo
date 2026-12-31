const BINARY_FBX_MAGIC = "Kaydara FBX Binary  ";

/** Enough leading bytes for either header. */
export const MODEL_SNIFF_BYTES = BINARY_FBX_MAGIC.length + 1;

const asciiAt = (bytes: Uint8Array, start: number, end: number): string =>
  String.fromCharCode(...bytes.subarray(start, end));

/**
 * A model file's type from its leading bytes: a GLB (`glTF`, container
 * version 2) or a binary FBX (its magic, then a NUL). The server's store types
 * a file by the same rule (`sniffMediaMime`) and refuses anything else, so a
 * file this answers undefined for would never reach another device.
 */
export function sniffModelMime(
  bytes: Uint8Array
): "model/gltf-binary" | "application/vnd.autodesk.fbx" | undefined {
  if (
    bytes.length >= 8 &&
    asciiAt(bytes, 0, 4) === "glTF" &&
    new DataView(bytes.buffer, bytes.byteOffset).getUint32(4, true) === 2
  ) {
    return "model/gltf-binary";
  }
  if (
    bytes.length >= MODEL_SNIFF_BYTES &&
    asciiAt(bytes, 0, BINARY_FBX_MAGIC.length) === BINARY_FBX_MAGIC &&
    bytes[BINARY_FBX_MAGIC.length] === 0
  ) {
    return "application/vnd.autodesk.fbx";
  }
  return;
}
