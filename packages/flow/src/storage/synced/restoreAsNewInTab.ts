import { RestoredNotListedError } from "@/storage/errors";
import { SYNC_OPEN_WAIT_MS } from "./constants";
import type { RestoreAsNewDeps } from "./types";

/**
 * One tab's restore of a deleted canvas as a new one (versions spec §7,
 * `restoreAsNew`), which resolves only once this tab's list names the new
 * canvas, so the route never opens an id its list does not hold yet. It
 * subscribes to `onListChange` before it sends, then reads the list as this
 * tab holds it (`rebuildList`) once the answer came: the stream's update can
 * land before the answer, and the first read finds it. When the id is
 * missing it asks `exchangeList()`, which answers once its `x:` row is
 * applied, and reads again; and again at every `onListChange`.
 * `SYNC_OPEN_WAIT_MS` after the answer it rejects with
 * `RestoredNotListedError` carrying the new id and name.
 */
export async function restoreAsNewInTab(
  deps: RestoreAsNewDeps,
  request: { canvasId: string }
): Promise<{ canvasId: string; name: string }> {
  let heard: () => void = () => undefined;
  const stopListening = deps.onListChange(() => heard());
  try {
    const { canvasId, name } = await deps.remote.restoreAsNew(
      deps.world,
      { canvasId: request.canvasId },
      deps.signal
    );
    const restored = { canvasId, name };
    return await new Promise<{ canvasId: string; name: string }>(
      (resolve, reject) => {
        let settled = false;
        const finish = (settle: () => void) => {
          if (!settled) {
            settled = true;
            cancelWait();
            settle();
          }
        };
        const cancelWait = deps.timers.start(
          () =>
            finish(() => reject(new RestoredNotListedError(canvasId, name))),
          SYNC_OPEN_WAIT_MS
        );
        const listed = async (): Promise<boolean> => {
          const named = (await deps.rebuildList()).some(
            ({ id }) => id === canvasId
          );
          if (named) {
            finish(() => resolve(restored));
          }
          return named;
        };
        const failed = (error: unknown) => finish(() => reject(error));
        heard = () => {
          listed().catch(failed);
        };
        listed()
          .then(async (named) => {
            if (!(named || settled)) {
              await deps.exchangeList();
              await listed();
            }
          })
          .catch(failed);
      }
    );
  } finally {
    stopListening();
  }
}
