import { get } from "idb-keyval";
import { isBlobLike } from "@/assets/isBlobLike";
import type { MediaStores } from "./types";

export async function getAsset(
  stores: MediaStores,
  assetId: string
): Promise<Blob | undefined> {
  const value: unknown = await get(assetId, stores.assets);
  if (value instanceof Blob) {
    return value;
  }
  if (isBlobLike(value)) {
    return new Blob([await value.arrayBuffer()], { type: value.type });
  }
  if (
    typeof value === "object" &&
    value !== null &&
    "data" in value &&
    Array.isArray(value.data) &&
    "type" in value &&
    typeof value.type === "string"
  ) {
    return new Blob([new Uint8Array(value.data)], { type: value.type });
  }
  return undefined;
}
