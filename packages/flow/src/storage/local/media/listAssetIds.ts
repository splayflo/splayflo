import { keys } from "idb-keyval";
import type { MediaStores } from "./types";

export async function listAssetIds(stores: MediaStores): Promise<string[]> {
  const allKeys = await keys(stores.assets);
  return allKeys.filter((key): key is string => typeof key === "string");
}
