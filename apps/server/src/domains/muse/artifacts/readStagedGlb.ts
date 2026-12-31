import type { Blob } from "node:buffer";
import { MAX_STORED_MEDIA_BYTES } from "@splayflo/wire";
import { readGlbJson } from "./readGlbJson";

const GLB = 0x46_54_6c_67;
const JSON_CHUNK = 0x4e_4f_53_4a;
const BIN_CHUNK = 0x00_4e_49_42;

export async function readStagedGlb(
  file: Blob,
  signal?: AbortSignal
): Promise<{ root: Record<string, unknown>; binAt: number } | null> {
  if (file.size < 20 || file.size > MAX_STORED_MEDIA_BYTES) {
    return null;
  }
  signal?.throwIfAborted();
  const header = new DataView(await file.slice(0, 20).arrayBuffer());
  const jsonLength = header.getUint32(12, true);
  if (
    header.getUint32(0, true) !== GLB ||
    header.getUint32(4, true) !== 2 ||
    header.getUint32(8, true) !== file.size ||
    header.getUint32(16, true) !== JSON_CHUNK ||
    jsonLength === 0 ||
    jsonLength % 4 !== 0 ||
    jsonLength > file.size - 20
  ) {
    return null;
  }
  const jsonEnd = 20 + jsonLength;
  let binAt = 0;
  let binLength: number | undefined;
  for (let offset = jsonEnd; offset < file.size; ) {
    signal?.throwIfAborted();
    if (offset > file.size - 8) {
      return null;
    }
    const chunk = new DataView(
      await file.slice(offset, offset + 8).arrayBuffer()
    );
    const length = chunk.getUint32(0, true);
    const kind = chunk.getUint32(4, true);
    if (
      length % 4 !== 0 ||
      length > file.size - offset - 8 ||
      kind === JSON_CHUNK
    ) {
      return null;
    }
    if (kind === BIN_CHUNK) {
      if (offset !== jsonEnd) {
        return null;
      }
      binAt = offset + 8;
      binLength = length;
    }
    offset += 8 + length;
  }
  const root = readGlbJson(
    new Uint8Array(await file.slice(20, jsonEnd).arrayBuffer()),
    binLength
  );
  return root ? { root, binAt } : null;
}
