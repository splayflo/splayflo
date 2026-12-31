import { isArray, isRecord } from "@/types/typeguards";

export type GltfObject = Record<string, unknown>;

export function gltfIndex(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function gltfObject(value: unknown): GltfObject | undefined {
  return isRecord(value) ? value : undefined;
}

export function gltfObjects(value: unknown): GltfObject[] | undefined {
  if (value === undefined) {
    return [];
  }
  if (isArray(value) && value.every(isRecord)) {
    return value;
  }
}

export function gltfAt(
  rows: readonly GltfObject[],
  index: unknown
): GltfObject | undefined {
  return gltfIndex(index) ? rows[index] : undefined;
}

/** Decode only data URIs with a known local media type and bounded base64. */
export function readGltfDataUri(
  value: unknown,
  types: readonly string[],
  maxBytes: number
) {
  if (typeof value !== "string") {
    return;
  }
  const comma = value.indexOf(",");
  if (comma < 0 || comma > 64) {
    return;
  }
  const type = value.slice(5, comma - 7);
  if (
    !types.includes(type) ||
    value.slice(0, comma) !== `data:${type};base64`
  ) {
    return;
  }
  const data = value.slice(comma + 1);
  if (
    data.length === 0 ||
    data.length > 4 * Math.ceil(maxBytes / 3) ||
    data.length % 4 !== 0 ||
    /[^A-Za-z0-9+/=]/.test(data) ||
    data.slice(0, -2).includes("=") ||
    (data.at(-2) === "=" && data.at(-1) !== "=")
  ) {
    return;
  }
  const bytes = Buffer.from(data, "base64");
  if (bytes.length > 0 && bytes.length <= maxBytes) {
    return { type, bytes };
  }
}
