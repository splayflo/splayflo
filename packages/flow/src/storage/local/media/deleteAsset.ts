import { del } from "idb-keyval";
import type { MediaStores } from "./types";

export async function deleteAsset(
  stores: MediaStores,
  assetId: string
): Promise<void> {
  await del(assetId, stores.assets);
}
