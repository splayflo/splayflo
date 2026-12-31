import { isArray, isRecord } from "@/types/typeguards";

function isUnsignedInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function hasGlbBufferViews(
  views: unknown,
  lengths: readonly number[]
): boolean {
  if (views === undefined) {
    return true;
  }
  return (
    isArray(views) &&
    views.every((entry) => {
      if (!isRecord(entry)) {
        return false;
      }
      const { buffer, byteOffset = 0, byteLength } = entry;
      if (
        !(
          isUnsignedInteger(buffer) &&
          isUnsignedInteger(byteOffset) &&
          isUnsignedInteger(byteLength)
        ) ||
        byteLength === 0
      ) {
        return false;
      }
      const length = lengths[buffer];
      return length !== undefined && byteLength <= length - byteOffset;
    })
  );
}

/** Shared GLB 2.0 JSON and buffer rules for full-file and staged readers. */
export function readGlbJson(json: Uint8Array, binLength?: number) {
  try {
    const root: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(json)
    );
    if (
      !(isRecord(root) && isRecord(root.asset)) ||
      typeof root.asset.version !== "string" ||
      !/^2\.\d+$/.test(root.asset.version)
    ) {
      return null;
    }
    const buffers = root.buffers === undefined ? [] : root.buffers;
    if (!isArray(buffers)) {
      return null;
    }
    const lengths: number[] = [];
    let embedded = false;
    for (const buffer of buffers) {
      if (
        !(isRecord(buffer) && isUnsignedInteger(buffer.byteLength)) ||
        buffer.byteLength === 0
      ) {
        return null;
      }
      const length = buffer.byteLength;
      // The URI-less first buffer is the binary chunk, with up to 3 pad bytes.
      if (
        typeof buffer.uri !== "string" &&
        (buffer.uri !== undefined ||
          lengths.length !== 0 ||
          binLength === undefined ||
          binLength < length ||
          binLength > length + 3)
      ) {
        return null;
      }
      embedded ||= buffer.uri === undefined;
      lengths.push(length);
    }
    return (binLength === undefined || embedded) &&
      hasGlbBufferViews(root.bufferViews, lengths)
      ? root
      : null;
  } catch {
    return null;
  }
}
