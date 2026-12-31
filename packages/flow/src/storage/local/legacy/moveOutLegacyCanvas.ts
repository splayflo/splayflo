import { removeCanvasFromIndex } from "@/canvases/removeCanvasFromIndex";
import type { FlowCanvasSnapshot } from "@/canvases/types";
import { CANVAS_INDEX_LOCK } from "@/storage/constants";
import { readCanvasIndex } from "@/storage/local/canvases/readCanvasIndex";
import { removeCanvasMeta } from "@/storage/local/canvases/removeCanvasMeta";
import { removeCanvasSnapshot } from "@/storage/local/canvases/removeCanvasSnapshot";
import { withCanvasLockIfAvailable } from "@/storage/local/canvases/withCanvasLockIfAvailable";
import { writeCanvasIndex } from "@/storage/local/canvases/writeCanvasIndex";
import { deleteChatHistory } from "@/storage/local/histories/deleteChatHistory";
import { deleteLlmHistory } from "@/storage/local/histories/deleteLlmHistory";
import { deleteTextEditorHistory } from "@/storage/local/histories/deleteTextEditorHistory";
import { readCanvasHistoryRecords } from "@/storage/local/histories/readCanvasHistoryRecords";
import { withWebLock } from "@/storage/local/withWebLock";
import type {
  FlowStorage,
  LegacyCanvas,
  LockManagerLike,
  MoveOutResult,
} from "@/storage/types";

type MoveOutOptions = {
  localStorage: Storage;
  locks: LockManagerLike | null;
  load: FlowStorage["canvases"]["load"];
};

/**
 * The local kind's `legacy.moveOut` (sync spec §7, §12, the question). Under
 * the canvas's lock, taken with `ifAvailable` (`open-elsewhere` while any tab,
 * this one included, has the canvas open), and the list lock, it reads the
 * canvas's list entry, its snapshot (absent: an empty canvas) and every raw
 * history record under `canvas:<id>:node:`, and hands them to `receive`.
 * Only a `moved` answer deletes the canvas here: the history records it
 * handed over (a key `parseHistoryKey` refuses stays), its snapshot and
 * meta, and its list entry last, whatever its ledger holds. A list that
 * cannot be read or does not hold the canvas, or a `load` that answers
 * `unreadable` or `waiting`, answers `unreadable` before `receive`; a read
 * or `receive` that throws answers `failed`. Neither deletes anything. Once
 * `receive` answered `moved` the canvas is in the account, so a delete that
 * throws still answers moved and logs what is left: the list entry goes
 * last, so the canvas stays listed, and the next move finds it, its
 * `receive` answers `moved` and the delete runs again.
 */
export async function moveOutLegacyCanvas(
  { localStorage, locks, load }: MoveOutOptions,
  canvasId: string,
  receive: (canvas: LegacyCanvas) => Promise<"moved" | "declined">
): Promise<MoveOutResult> {
  try {
    const outcome = await withCanvasLockIfAvailable(locks, canvasId, () =>
      withWebLock(
        locks,
        CANVAS_INDEX_LOCK,
        async (): Promise<MoveOutResult> => {
          const list = readCanvasIndex(localStorage);
          const entry =
            list.kind === "present"
              ? list.value.canvases.find((listed) => listed.id === canvasId)
              : undefined;
          if (entry === undefined) {
            return { moved: false, reason: "unreadable" };
          }
          const loaded = await load(canvasId);
          let snapshot: FlowCanvasSnapshot;
          switch (loaded.kind) {
            // `waiting` holds nothing to hand over: an empty canvas here
            // would be deleted on `moved`. The local kind never answers it.
            case "unreadable":
            case "waiting":
              return { moved: false, reason: "unreadable" };
            case "absent":
              snapshot = { nodes: [], edges: [], viewport: null };
              break;
            case "present":
              snapshot = loaded.value.snapshot;
              break;
            default: {
              const _exhaustive: never = loaded;
              throw new Error(
                `Unhandled load answer: ${JSON.stringify(_exhaustive)}`
              );
            }
          }
          const records = await readCanvasHistoryRecords(canvasId);
          const answer = await receive({
            canvasId,
            name: entry.name,
            createdAt: entry.createdAt,
            snapshot,
            records,
          });
          if (answer === "declined") {
            return { moved: false, reason: "declined" };
          }

          // Exactly the records handed over (`parseHistoryKey` rebuilds each
          // key), never by prefix: a key it refuses was not moved, and only
          // an explicit choice loses a history (storage seam 3.1). The list
          // entry last, from a fresh read: a failure before it leaves a
          // listed canvas the next move finds again.
          const deletes: { part: string; run: () => Promise<void> }[] = [
            ...Object.keys(records.llm).map((nodeId) => ({
              part: `llm history ${nodeId}`,
              run: () => deleteLlmHistory(canvasId, nodeId),
            })),
            ...Object.keys(records.textEditor).map((nodeId) => ({
              part: `text editor history ${nodeId}`,
              run: () => deleteTextEditorHistory(canvasId, nodeId),
            })),
            ...Object.keys(records.chat).map((nodeId) => ({
              part: `chat history ${nodeId}`,
              run: () => deleteChatHistory(canvasId, nodeId),
            })),
            {
              part: "snapshot",
              run: async () => removeCanvasSnapshot(canvasId, localStorage),
            },
            {
              part: "meta",
              run: async () => removeCanvasMeta(localStorage, canvasId),
            },
            {
              part: "list entry",
              run: async () => {
                const latest = readCanvasIndex(localStorage);
                if (latest.kind !== "present") {
                  throw new Error("the canvas list could not be read again");
                }
                writeCanvasIndex(
                  removeCanvasFromIndex(latest.value, canvasId),
                  localStorage
                );
              },
            },
          ];
          // From here the canvas is in the account: a delete that throws
          // still answers moved, never `failed` (the move would skip the
          // canvas, or move what is left as a new canvas). It stays listed;
          // the next move's `receive` answers `moved` (`wasMoved`) and this
          // delete runs again.
          let deleted = 0;
          try {
            for (const { run } of deletes) {
              await run();
              deleted += 1;
            }
          } catch (error) {
            console.warn(
              `flow: canvas ${canvasId} moved, but deleting its legacy copy failed; left:`,
              deletes.slice(deleted).map(({ part }) => part),
              error
            );
          }
          return { moved: true };
        }
      )
    );
    return outcome.ran
      ? outcome.value
      : { moved: false, reason: "open-elsewhere" };
  } catch (error) {
    console.warn(`flow: moving canvas ${canvasId} out failed`, error);
    return { moved: false, reason: "failed" };
  }
}
