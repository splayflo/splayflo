import { atom } from "nanostores";
import { sha256Blob } from "@/assets/sha256Blob";
import type { FlowCanvasSnapshot } from "@/canvases/types";
import { CanvasLeaseReleasedError } from "@/storage/errors";
import type {
  CanvasLease,
  FlowStorage,
  LeaseStatus,
  SaveStatus,
} from "@/storage/types";
import { clearFlowChatHistory } from "@/stores/flowChatHistories";
import { clearFlowLlmHistory } from "@/stores/flowLlmHistories";
import { clearFlowTextEditorHistory } from "@/stores/flowTextEditorHistories";
import {
  createMemoryHistories,
  type MemoryHistorySeeds,
} from "./createMemoryHistories";

/** One fixed scene, with no account, sync, browser storage, or media transport. */
export function createTransientFlowStorage(input: {
  snapshot: FlowCanvasSnapshot;
  histories?: (canvasId: string) => MemoryHistorySeeds;
  media?: ReadonlyMap<string, Blob>;
  allowModelViewRenders?: boolean;
  allowComposeRenders?: boolean;
  allowVideoEdits?: boolean;
}) {
  const canvasId = `demo-${crypto.randomUUID()}`;
  const fingerprint = canvasId;
  const seed = structuredClone(input.snapshot);
  const nodeTypes = new Map(seed.nodes.map((node) => [node.id, node.type]));
  let snapshot = structuredClone(seed);
  let disposed = false;
  const releases = new Set<() => void>();
  const saved = atom<SaveStatus>("saved");
  const session = atom<LeaseStatus | "none">("none");
  const histories = createMemoryHistories(
    canvasId,
    input.histories?.(canvasId)
  );
  const media = new Map(input.media);
  const refuse = () => {
    throw new Error("This demo has a fixed scene");
  };
  const alive = () => {
    if (disposed) {
      throw new CanvasLeaseReleasedError("The demo has closed");
    }
  };
  const storage: FlowStorage = {
    account: null,
    sync: null,
    deviceId: () => canvasId,
    idle: async () => ({ failed: false }),
    media: {
      get: async (hash) => {
        alive();
        return media.get(hash);
      },
      put: async (blob, options) => {
        alive();
        // A Compose pull retains a file it just read from this same store.
        if (input.allowComposeRenders && !options?.deviceOnly) {
          for (const [id, stored] of media) {
            if (blob === stored) {
              return id;
            }
          }
        }
        const renderAllowed =
          (input.allowModelViewRenders && blob.type === "image/png") ||
          (input.allowComposeRenders && blob.type === "image/webp") ||
          (input.allowVideoEdits && blob.type === "video/mp4");
        if (!(renderAllowed && options?.deviceOnly)) {
          return refuse();
        }
        const hash = await sha256Blob(blob);
        alive();
        media.set(hash, blob);
        return hash;
      },
      collectGarbage: async () => ({ ran: false, reason: "stopped" }),
      sendQueued: async () => ({ ran: false, reason: "no-remote" }),
    },
    canvases: {
      list: async () => ({ kind: "present", value: [] }),
      rebuildList: async () => [],
      lastOpened: async () => null,
      setLastOpened: async () => refuse(),
      create: async () => refuse(),
      rename: async () => refuse(),
      remove: async () => refuse(),
      readForExport: async () => ({ kind: "absent" }),
      load: async (id) => {
        alive();
        return id === canvasId
          ? {
              kind: "present",
              value: { snapshot: structuredClone(snapshot), fingerprint },
            }
          : { kind: "absent" };
      },
      whenClosed: async () => undefined,
      openElsewhere: async () => false,
      saveStatus: () => saved,
      sessionStatus: () => session,
      lease: (id) => {
        alive();
        if (id !== canvasId) {
          return refuse();
        }
        let released = false;
        const status = atom<LeaseStatus>("owner");
        session.set("owner");
        const assertOpen = () => {
          alive();
          if (released) {
            throw new CanvasLeaseReleasedError("The demo lease has closed");
          }
        };
        const release = () => {
          released = true;
          releases.delete(release);
          if (releases.size === 0) {
            session.set("none");
          }
        };
        releases.add(release);
        const lease: CanvasLease = {
          canvasId,
          status,
          document: null,
          repairsAtOpen: false,
          whenOwner: async () => assertOpen(),
          registerFlush: () => ({
            setPending: () => undefined,
            unregister: () => undefined,
          }),
          histories: {
            hydrate: (kind, nodeId) => {
              assertOpen();
              return histories.hydrate(kind, nodeId);
            },
            update: (kind, nodeId, change) => {
              assertOpen();
              return histories.update(kind, nodeId, change);
            },
            removeOrphans: async () => 0,
            replaceUnreadable: async () => refuse(),
          },
          save: async (next) => {
            assertOpen();
            if (
              new Set(next.nodes.map((node) => node.id)).size !==
                next.nodes.length ||
              next.nodes.some(
                (node) =>
                  !nodeTypes.has(node.id) ||
                  nodeTypes.get(node.id) !== node.type
              )
            ) {
              return refuse();
            }
            snapshot = structuredClone(next);
          },
          release,
        };
        return lease;
      },
    },
  };
  return {
    storage,
    canvasId,
    fingerprint,
    dispose: () => {
      disposed = true;
      media.clear();
      for (const release of releases) {
        release();
      }
      for (const node of seed.nodes) {
        clearFlowLlmHistory(canvasId, node.id);
        clearFlowTextEditorHistory(canvasId, node.id);
        clearFlowChatHistory(canvasId, node.id);
      }
    },
  };
}
