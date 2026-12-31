import { createCanvasMeta } from "@/canvases/createCanvasMeta";
import { isFlowCanvasSnapshot } from "@/canvases/isFlowCanvasSnapshot";
import { nextCanvasName } from "@/canvases/nextCanvasName";
import { removeCanvasFromIndex } from "@/canvases/removeCanvasFromIndex";
import { renameCanvasInIndex } from "@/canvases/renameCanvasInIndex";
import type { FlowCanvasMeta } from "@/canvases/types";
import { CANVAS_INDEX_LOCK } from "@/storage/constants";
import { CanvasListUnreadableError } from "@/storage/errors";
import { withWebLock } from "@/storage/local/withWebLock";
import type { CanvasListEntry, RemoveResult } from "@/storage/types";
import { errorText } from "@/utils/errorText";
import { fingerprintText } from "@/utils/fingerprintText";
import { EMPTY_CANVAS_INDEX, FLOW_CANVAS_INDEX_KEY } from "./constants";
import { listStoredCanvasIds } from "./listStoredCanvasIds";
import { readCanvasIndex } from "./readCanvasIndex";
import { readCanvasMeta } from "./readCanvasMeta";
import { readCanvasSnapshotText } from "./readCanvasSnapshotText";
import { readLastOpened } from "./readLastOpened";
import { recoveredCanvasEntries } from "./recoveredCanvasEntries";
import { removeCanvasMeta } from "./removeCanvasMeta";
import { removeCanvasSnapshot } from "./removeCanvasSnapshot";
import type { LocalCanvases, LocalCanvasesOptions } from "./types";
import { withCanvasLockIfAvailable } from "./withCanvasLockIfAvailable";
import { writeCanvasIndex } from "./writeCanvasIndex";
import { writeCanvasIndexBackup } from "./writeCanvasIndexBackup";
import { writeCanvasSnapshotStrict } from "./writeCanvasSnapshotStrict";
import { writeLastOpened } from "./writeLastOpened";

/**
 * The local kind's canvas list and snapshots, on the `Storage` it is given.
 * A list or snapshot that cannot be read, parsed or validated reads as
 * unreadable, and nothing here writes over it: create and rename reject with
 * `CanvasListUnreadableError`, and remove refuses (D12). `remove` also refuses,
 * with `open-elsewhere`, while another tab holds or waits for the canvas's lock
 * (D7). A write that storage refuses throws, so the caller can say so.
 */
export function createLocalCanvases({
  localStorage: storage,
  locks,
  deleteCanvasHistories,
  hasMediaJobs,
  now,
}: LocalCanvasesOptions): LocalCanvases {
  const withMeta = (entries: readonly FlowCanvasMeta[]): CanvasListEntry[] =>
    entries.map((entry): CanvasListEntry => {
      const meta = readCanvasMeta(storage, entry.id);

      return meta === null
        ? { ...entry, editedAt: entry.updatedAt }
        : { ...entry, editedAt: meta.updatedAt, nodeCount: meta.nodeCount };
    });

  const load: LocalCanvases["load"] = async (id) => {
    let text: string | null;
    try {
      text = readCanvasSnapshotText(storage, id);
    } catch (error) {
      return {
        kind: "unreadable",
        reason: `the canvas could not be read: ${errorText(error)}`,
      };
    }
    if (text === null) {
      return { kind: "absent" };
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      return {
        kind: "unreadable",
        reason: `the canvas is not valid JSON: ${errorText(error)}`,
      };
    }
    return isFlowCanvasSnapshot(parsed)
      ? {
          kind: "present",
          value: { snapshot: parsed, fingerprint: fingerprintText(text) },
        }
      : {
          kind: "unreadable",
          reason: "the canvas does not have the shape of a canvas",
        };
  };

  return {
    list: async () => {
      const read = readCanvasIndex(storage);

      return read.kind === "present"
        ? { kind: "present", value: withMeta(read.value.canvases) }
        : read;
    },

    rebuildList: () =>
      withWebLock(locks, CANVAS_INDEX_LOCK, () => {
        const read = readCanvasIndex(storage);
        if (read.kind === "present") {
          return withMeta(read.value.canvases);
        }
        if (read.kind === "unreadable") {
          // The text as stored, so nothing that list held is lost. A read
          // that throws here throws out of the rebuild: nothing is written.
          const text = storage.getItem(FLOW_CANVAS_INDEX_KEY);
          if (text !== null) {
            writeCanvasIndexBackup(storage, text, now);
          }
        }
        const recovered = recoveredCanvasEntries(
          storage,
          listStoredCanvasIds(storage),
          now,
          1
        );
        writeCanvasIndex(
          { ...EMPTY_CANVAS_INDEX, canvases: recovered },
          storage
        );
        return withMeta(recovered);
      }),

    lastOpened: async () => {
      const own = readLastOpened(storage);
      if (own !== null) {
        return own;
      }
      const read = readCanvasIndex(storage);

      return read.kind === "present" ? read.value.lastActiveId : null;
    },

    setLastOpened: async (id) => {
      writeLastOpened(storage, id);
    },

    create: (input) =>
      withWebLock(locks, CANVAS_INDEX_LOCK, () => {
        const read = readCanvasIndex(storage);
        if (read.kind === "unreadable") {
          throw new CanvasListUnreadableError(read.reason);
        }
        const index = read.kind === "present" ? read.value : EMPTY_CANVAS_INDEX;
        const meta = createCanvasMeta(
          input?.name ?? nextCanvasName(index.canvases)
        );

        // The list entry first: a failure part-way leaves a listed canvas
        // that opens empty, never a snapshot nobody can see.
        writeCanvasIndex(
          { ...index, canvases: [...index.canvases, meta] },
          storage
        );
        writeCanvasSnapshotStrict(
          meta.id,
          input?.snapshot ?? { nodes: [], edges: [], viewport: null },
          storage
        );

        return meta;
      }),

    rename: (id, name) =>
      withWebLock(locks, CANVAS_INDEX_LOCK, () => {
        const read = readCanvasIndex(storage);
        if (read.kind === "unreadable") {
          throw new CanvasListUnreadableError(read.reason);
        }
        if (read.kind === "present") {
          writeCanvasIndex(renameCanvasInIndex(read.value, id, name), storage);
        }
      }),

    remove: async (id, options) => {
      // The canvas's own lock first, then the list's. A tab that has the
      // canvas open holds the first, so nothing is removed under it, and it
      // never saves the canvas back after the removal (D7).
      const outcome = await withCanvasLockIfAvailable(locks, id, () =>
        withWebLock(
          locks,
          CANVAS_INDEX_LOCK,
          async (): Promise<RemoveResult> => {
            const read = readCanvasIndex(storage);
            if (read.kind === "unreadable") {
              return { removed: false, reason: "list-unreadable" };
            }
            if (
              read.kind === "absent" ||
              !read.value.canvases.some((entry) => entry.id === id)
            ) {
              return { removed: false, reason: "not-found" };
            }

            const loaded = await load(id);
            // A snapshot that cannot be read goes only once the person confirmed it.
            if (loaded.kind === "unreadable" && options?.unreadable !== true) {
              return { removed: false, reason: "unreadable" };
            }
            // A media job ledger entry is the only record of a job that may
            // still bill or deliver, so its canvas stays. A snapshot that is
            // absent or unreadable holds no entry this check can see.
            if (
              loaded.kind === "present" &&
              hasMediaJobs(loaded.value.snapshot)
            ) {
              return { removed: false, reason: "has-media-jobs" };
            }

            await deleteCanvasHistories(id);
            removeCanvasSnapshot(id, storage);
            removeCanvasMeta(storage, id);
            // The list entry last, from a fresh read: a failure before this
            // line leaves a listed canvas that can be deleted again.
            const latest = readCanvasIndex(storage);
            if (latest.kind !== "present") {
              return { removed: false, reason: "list-unreadable" };
            }
            writeCanvasIndex(removeCanvasFromIndex(latest.value, id), storage);

            return { removed: true };
          }
        )
      );

      return outcome.ran
        ? outcome.value
        : { removed: false, reason: "open-elsewhere" };
    },

    load,
  };
}
