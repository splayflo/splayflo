import { get } from "idb-keyval";
import { getThumbsStore } from "./getThumbsStore";
import { isBlobLike } from "./isBlobLike";

export async function readThumb(assetId: string): Promise<Blob | undefined> {
  const value: unknown = await get(assetId, getThumbsStore());
  if (value instanceof Blob) {
    return value;
  }
  if (isBlobLike(value)) {
    return new Blob([await value.arrayBuffer()], { type: value.type });
  }
  return undefined;
}
