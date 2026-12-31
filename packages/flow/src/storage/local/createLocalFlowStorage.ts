import { hasMediaLedgerEntries } from "@/nodes/llm/hasMediaLedgerEntries";
import { ABSENT_FINGERPRINT } from "@/storage/constants";
import { createLocalCanvases } from "@/storage/local/canvases/createLocalCanvases";
import { readCanvasSnapshotText } from "@/storage/local/canvases/readCanvasSnapshotText";
import { saveCanvasSnapshot } from "@/storage/local/canvases/saveCanvasSnapshot";
import { deleteCanvasChatHistories } from "@/storage/local/histories/deleteCanvasChatHistories";
import { deleteCanvasLlmHistories } from "@/storage/local/histories/deleteCanvasLlmHistories";
import { deleteCanvasTextEditorHistories } from "@/storage/local/histories/deleteCanvasTextEditorHistories";
import { moveOutLegacyCanvas } from "@/storage/local/legacy/moveOutLegacyCanvas";
import { createLocalMedia } from "@/storage/local/media/createLocalMedia";
import { createMediaStores } from "@/storage/local/media/createMediaStores";
import { readStoredMediaReferenceSet } from "@/storage/local/mediaCleanup/readStoredMediaReferenceSet";
import { readCanvasForExport } from "@/storage/local/readCanvasForExport";
import { readDeviceId } from "@/storage/local/readDeviceId";
import { createCanvasSessions } from "@/storage/session/createCanvasSessions";
import { createRecordQueue } from "@/storage/session/createRecordQueue";
import type {
  LocalFlowStorage,
  LocalFlowStorageOptions,
} from "@/storage/types";
import { fingerprintText } from "@/utils/fingerprintText";

/**
 * The local kind: canvases in `localStorage`, histories and media in
 * IndexedDB, and one session per open canvas under the Web Lock
 * `flow:canvas:<id>`. Each app builds one at startup. Given a media remote,
 * stored media also goes to the server (media store spec §5). Media opens
 * its stores through `indexedDB` (the global one by default), so two
 * storages over two factories are two devices (sync spec §7). It has no
 * account and no sync client; `legacy` moves its canvases out, and names
 * the media they hold, for a synced kind built beside it (sync spec §7, §12).
 */
export function createLocalFlowStorage({
  localStorage,
  locks,
  now,
  mediaRemote,
  isOnline,
  timers,
  indexedDB,
  onRefused,
}: LocalFlowStorageOptions): LocalFlowStorage {
  const canvases = createLocalCanvases({
    localStorage,
    locks,
    now,
    deleteCanvasHistories: async (canvasId) => {
      await deleteCanvasLlmHistories(canvasId);
      await deleteCanvasTextEditorHistories(canvasId);
      await deleteCanvasChatHistories(canvasId);
    },
    hasMediaJobs: (snapshot) =>
      snapshot.nodes.some((node) => hasMediaLedgerEntries(node.data)),
  });
  const sessions = createCanvasSessions({
    locks,
    queue: createRecordQueue(),
    isListed: async (id) => {
      const list = await canvases.list();
      return (
        list.kind === "present" && list.value.some((entry) => entry.id === id)
      );
    },
    storedFingerprint: async (id) => {
      const text = readCanvasSnapshotText(localStorage, id);
      return text === null ? ABSENT_FINGERPRINT : fingerprintText(text);
    },
    // A synchronous write inside an async function: it still runs inside the
    // `save` call, and a refused write becomes the promise's rejection.
    saveSnapshot: async (id, snapshot) => {
      saveCanvasSnapshot(localStorage, now, id, snapshot);
    },
    now,
  });

  // Read at every call. Only an id whose write storage refused is kept, so
  // the page keeps one id while nothing is stored.
  let unstoredDeviceId: string | null = null;

  return {
    deviceId: () => {
      const read = readDeviceId(localStorage, unstoredDeviceId);
      unstoredDeviceId = read.stored ? null : read.id;
      return read.id;
    },
    account: null,
    sync: null,
    canvases: {
      ...canvases,
      readForExport: (id) => readCanvasForExport(canvases.load, id),
      lease: sessions.lease,
      whenClosed: sessions.whenClosed,
      sessionStatus: sessions.sessionStatus,
      openElsewhere: sessions.openElsewhere,
      saveStatus: sessions.saveStatus,
    },
    media: createLocalMedia({
      stores: createMediaStores(indexedDB),
      localStorage,
      locks,
      now,
      mediaRemote,
      isOnline,
      timers,
      onRefused,
    }),
    idle: sessions.idle,
    legacy: {
      moveOut: (canvasId, receive) =>
        moveOutLegacyCanvas(
          { localStorage, locks, load: canvases.load },
          canvasId,
          receive
        ),
      mediaReferences: () => readStoredMediaReferenceSet(localStorage),
    },
  };
}
