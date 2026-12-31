import { set } from "idb-keyval";
import { getThumbsStore } from "./getThumbsStore";

export async function writeThumb(assetId: string, blob: Blob): Promise<void> {
  await set(assetId, blob, getThumbsStore());
}
