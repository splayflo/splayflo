import { del, delMany, get, keys } from "idb-keyval";
import { getThumbsStore } from "@/assets/getThumbsStore";
import { MEDIA_LOCK } from "@/storage/constants";
import { deleteAsset } from "@/storage/local/media/deleteAsset";
import { listAssetIds } from "@/storage/local/media/listAssetIds";
import type { MediaStores } from "@/storage/local/media/types";
import type { LockManagerLike } from "@/storage/types";

/**
 * Step 4 of a pass (storage seam §7), under `flow:media`, exclusive. Each
 * planned blob is deleted, with its thumbnail and mark, only if its mark is
 * still there and still more than `grace` old (`MEDIA_GRACE_MS`; with a
 * `grace` of 0, still there): a `put` since the plan cleared it. A mark that is not a finite number is junk, which the
 * next pass marks again from now, never a reason to delete. Then thumbnails
 * and marks whose blob is gone go too. Only with Web Locks: without them a
 * put could race the delete.
 */
export async function deleteExpiredMedia(input: {
  stores: MediaStores;
  locks: LockManagerLike;
  expired: readonly string[];
  now: () => number;
  grace: number;
}): Promise<number> {
  const { stores, grace } = input;
  return await input.locks.request(MEDIA_LOCK, {}, async () => {
    let deleted = 0;
    for (const id of input.expired) {
      const mark: unknown = await get(id, stores.marks);
      const now = input.now();
      if (
        typeof mark !== "number" ||
        !Number.isFinite(mark) ||
        (grace !== 0 && now - Math.min(mark, now) <= grace)
      ) {
        continue;
      }
      await deleteAsset(stores, id);
      await del(id, getThumbsStore());
      await del(id, stores.marks);
      deleted += 1;
    }

    const stored = new Set(await listAssetIds(stores));
    const withoutBlob = (all: IDBValidKey[]) =>
      all.filter((key) => typeof key === "string" && !stored.has(key));
    await delMany(withoutBlob(await keys(getThumbsStore())), getThumbsStore());
    await delMany(withoutBlob(await keys(stores.marks)), stores.marks);
    return deleted;
  });
}
