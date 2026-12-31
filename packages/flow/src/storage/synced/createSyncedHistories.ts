import {
  chatHistoryDocId,
  HISTORY_VERSIONS,
  isSameJson,
  llmHistoryDocId,
  textHistoryDocId,
  writeHistoryChange,
  writeHistoryDoc,
} from "@splayflo/sync";
import type * as Y from "yjs";
import { createEmptyChatHistory } from "@/chatHistory/createEmptyChatHistory";
import { isFlowChatHistoryRecord } from "@/chatHistory/isFlowChatHistoryRecord";
import { createEmptyLlmHistory } from "@/llmHistory/createEmptyLlmHistory";
import { isFlowLlmHistoryRecord } from "@/llmHistory/isFlowLlmHistoryRecord";
import {
  CanvasLeaseReleasedError,
  HistoryUnreadableError,
} from "@/storage/errors";
import { historyQueueKey } from "@/storage/local/histories/historyQueueKey";
import type {
  CanvasHistories,
  HistoryKind,
  HistoryRecordOf,
  Read,
} from "@/storage/types";
import { publishFlowChatHistory } from "@/stores/flowChatHistories";
import { publishFlowLlmHistory } from "@/stores/flowLlmHistories";
import { publishFlowTextEditorHistory } from "@/stores/flowTextEditorHistories";
import { createEmptyTextEditorHistory } from "@/textEditorHistory/createEmptyTextEditorHistory";
import { isFlowTextEditorHistoryRecord } from "@/textEditorHistory/isFlowTextEditorHistoryRecord";
import { readHistoryRecord } from "./readHistoryRecord";
import type { SyncedHistoriesOptions } from "./types";

type HistoryDoc<K extends HistoryKind> = {
  docId: (canvasId: string, nodeId: string) => string;
  isRecord: (value: unknown) => value is HistoryRecordOf<K>;
  /** Puts a record in the kind's on-screen copy. */
  publish: (record: HistoryRecordOf<K>) => void;
  /** What a node with no history shows, and what `replaceUnreadable` writes. */
  empty: (
    canvasId: string,
    nodeId: string,
    updatedAt: number
  ) => HistoryRecordOf<K>;
};

/** One entry per kind, so `HISTORY_DOCS[kind]` is typed by the kind it reads. */
const HISTORY_DOCS: { [K in HistoryKind]: HistoryDoc<K> } = {
  llm: {
    docId: llmHistoryDocId,
    isRecord: isFlowLlmHistoryRecord,
    publish: publishFlowLlmHistory,
    empty: createEmptyLlmHistory,
  },
  textEditor: {
    docId: textHistoryDocId,
    isRecord: isFlowTextEditorHistoryRecord,
    publish: publishFlowTextEditorHistory,
    empty: createEmptyTextEditorHistory,
  },
  chat: {
    docId: chatHistoryDocId,
    isRecord: isFlowChatHistoryRecord,
    publish: publishFlowChatHistory,
    empty: createEmptyChatHistory,
  },
};

/** The live copy a history's changes from elsewhere are heard on, and what this lease last published from it. */
type Watched = { doc: Y.Doc; published: unknown };

// Every lease watching the same live document must wait for its local row.
const pendingHistoryRows = new WeakSet<Y.Doc>();

/**
 * The synced kind's histories for one lease (sync spec §7, "Histories"),
 * over the tab's live documents (`llm:<canvas>:<node>`,
 * `text:<canvas>:<node>`, `chat:<canvas>:<node>`). As in the local kind, every read and write of a
 * record runs in that record's queue, writes ask `assertOwner` when they are
 * asked for, and nothing is published once the lease is released (`isLive`).
 *
 * - `hydrate` opens the history's live copy, reads it (`readHistoryRecord`:
 *   absent while it holds nothing, unreadable with the reason), publishes
 *   the record (an empty one, stamped `now`, when absent) and answers it.
 *   Once the lease is released it reads only a copy still open: a copy
 *   opened then would stay open, since its session has closed.
 * - `update` reads, applies the change, validates the result, and writes
 *   the difference from the record as read (`writeHistoryChange`; the whole
 *   record, `writeHistoryDoc`, into an absent one) as one local transaction,
 *   which the live documents write as a row. Once the row commits it
 *   publishes and answers the record as read from the live copy then, so a
 *   change from elsewhere merged meanwhile is not lost in the hooks.
 * - A change from elsewhere (any transaction that is not local: the stream,
 *   an exchange, the relay, a bring-up) republishes the record as read when
 *   it differs from what this lease last published; `numberConfirmed` is
 *   stripped by the read, so a confirmation alone republishes nothing.
 * - `removeOrphans` answers 0 and touches nothing: the server cleans
 *   orphans up (§11).
 * - `replaceUnreadable` deletes every version and writes the plain fields
 *   of an empty record, in one transaction: an ordinary local update, so
 *   every device gets the empty history.
 */
export function createSyncedHistories({
  canvasId,
  queue,
  live,
  assertOwner,
  isLive,
  now,
}: SyncedHistoriesOptions): CanvasHistories {
  // An unreadable record is logged once per lease: the legacy hydrate and
  // the node's own hook both read it at open, and a change from elsewhere
  // reads it again.
  const loggedUnreadable = new Set<string>();
  const watched = new Map<string, Watched>();

  const logUnreadable = (kind: HistoryKind, nodeId: string, reason: string) => {
    const key = historyQueueKey(canvasId, nodeId, kind);
    if (loggedUnreadable.has(key)) {
      return;
    }
    loggedUnreadable.add(key);
    console.warn(
      `flow: the ${kind} history of node ${nodeId} on canvas ${canvasId} could not be read: ${reason}`
    );
  };

  /** Publishes the record read from `doc`, and remembers it as what this lease shows from that copy. */
  const publish = <K extends HistoryKind>(
    kind: K,
    docId: string,
    doc: Y.Doc,
    record: HistoryRecordOf<K>
  ) => {
    const entry = watched.get(docId);
    if (entry?.doc === doc) {
      entry.published = record;
    }
    HISTORY_DOCS[kind].publish(record);
  };

  /** Hears the copy's changes from elsewhere while the lease is live; a copy opened again is a new copy, heard anew. */
  const watch = <K extends HistoryKind>(
    kind: K,
    nodeId: string,
    docId: string,
    doc: Y.Doc
  ) => {
    if (watched.get(docId)?.doc === doc) {
      return;
    }
    const entry: Watched = { doc, published: null };
    watched.set(docId, entry);
    const heard = (
      _update: Uint8Array,
      _origin: unknown,
      _doc: Y.Doc,
      transaction: Y.Transaction
    ) => {
      if (transaction.local || pendingHistoryRows.has(doc)) {
        return;
      }
      if (!isLive()) {
        doc.off("update", heard);
        if (watched.get(docId) === entry) {
          watched.delete(docId);
        }
        return;
      }
      const read = readHistoryRecord(doc, kind, canvasId, nodeId);
      if (read.kind === "unreadable") {
        logUnreadable(kind, nodeId, read.reason);
      } else if (
        read.kind === "present" &&
        !isSameJson(read.value, entry.published)
      ) {
        publish(kind, docId, doc, read.value);
      }
    };
    doc.on("update", heard);
  };

  const open = async <K extends HistoryKind>(
    kind: K,
    nodeId: string,
    docId: string
  ): Promise<Y.Doc> => {
    const doc = await live.open(docId);
    if (isLive()) {
      watch(kind, nodeId, docId, doc);
    }
    return doc;
  };

  /** After a write: publishes and answers the record the live copy reads now; null when it is closed or reads no record. */
  const readWritten = <K extends HistoryKind>(
    kind: K,
    nodeId: string,
    docId: string
  ): HistoryRecordOf<K> | null => {
    const doc = live.get(docId);
    if (doc === null) {
      return null;
    }
    const read = readHistoryRecord(doc, kind, canvasId, nodeId);
    if (read.kind !== "present") {
      if (read.kind === "unreadable") {
        logUnreadable(kind, nodeId, read.reason);
      }
      return null;
    }
    if (isLive()) {
      publish(kind, docId, doc, read.value);
    }
    return read.value;
  };

  const hydrate = <K extends HistoryKind>(
    kind: K,
    nodeId: string
  ): Promise<Read<HistoryRecordOf<K>>> => {
    // Asked now: a read asked for while the lease is live runs before its
    // session closes (the close waits for the record queue), so the copy it
    // opens is closed with the session.
    const mayOpen = isLive();
    return queue.run(
      historyQueueKey(canvasId, nodeId, kind),
      async (): Promise<Read<HistoryRecordOf<K>>> => {
        const io = HISTORY_DOCS[kind];
        const docId = io.docId(canvasId, nodeId);
        const doc = mayOpen ? await open(kind, nodeId, docId) : live.get(docId);
        if (doc === null) {
          throw new CanvasLeaseReleasedError(
            `The lease on canvas ${canvasId} was released`
          );
        }
        const read = readHistoryRecord(doc, kind, canvasId, nodeId);
        if (read.kind === "unreadable") {
          logUnreadable(kind, nodeId, read.reason);
        } else if (isLive()) {
          publish(
            kind,
            docId,
            doc,
            read.kind === "present"
              ? read.value
              : io.empty(canvasId, nodeId, now())
          );
        }
        return read;
      }
    );
  };

  const update = <K extends HistoryKind>(
    kind: K,
    nodeId: string,
    change: (current: HistoryRecordOf<K> | null) => HistoryRecordOf<K> | null
  ): Promise<HistoryRecordOf<K> | null> => {
    // Asked now, so a write requested while the lease is owner still lands
    // after a later release; the queued task waits for the answer.
    const owner = assertOwner();
    // Marks the refusal handled now; the queued task awaits `owner` and
    // passes the same error to the caller.
    owner.catch(() => undefined);
    return queue.run(
      historyQueueKey(canvasId, nodeId, kind),
      async () => {
        await owner;
        const io = HISTORY_DOCS[kind];
        const docId = io.docId(canvasId, nodeId);
        const doc = await open(kind, nodeId, docId);
        const read = readHistoryRecord(doc, kind, canvasId, nodeId);
        if (read.kind === "unreadable") {
          throw new HistoryUnreadableError(
            `The ${kind} history of node ${nodeId} could not be read: ${read.reason}`
          );
        }
        const current = read.kind === "present" ? read.value : null;
        const next = change(current);
        if (next === null || next === current) {
          return current;
        }
        if (
          !io.isRecord(next) ||
          next.canvasId !== canvasId ||
          next.nodeId !== nodeId
        ) {
          throw new Error("invalid history record");
        }
        pendingHistoryRows.add(doc);
        try {
          await live.write(docId, (written) => {
            if (current === null) {
              writeHistoryDoc(written, next);
            } else {
              writeHistoryChange(written, current, next);
            }
          });
        } catch (error) {
          if (live.get(docId) === doc) {
            live.close(docId);
          }
          throw error;
        } finally {
          pendingHistoryRows.delete(doc);
        }
        return readWritten(kind, nodeId, docId) ?? next;
      },
      { write: true }
    );
  };

  const replaceUnreadable = <K extends HistoryKind>(
    kind: K,
    nodeId: string
  ): Promise<void> => {
    const owner = assertOwner();
    owner.catch(() => undefined);
    return queue.run(
      historyQueueKey(canvasId, nodeId, kind),
      async () => {
        await owner;
        const io = HISTORY_DOCS[kind];
        const docId = io.docId(canvasId, nodeId);
        const doc = await open(kind, nodeId, docId);
        const read = readHistoryRecord(doc, kind, canvasId, nodeId);
        if (read.kind !== "unreadable") {
          return;
        }
        console.warn(
          `flow: replacing the unreadable ${kind} history of node ${nodeId} on canvas ${canvasId} with an empty one: ${read.reason}`
        );
        const empty = io.empty(canvasId, nodeId, now());
        await live.write(docId, (written) => {
          const versions = written.getMap<unknown>(HISTORY_VERSIONS);
          for (const versionId of [...versions.keys()]) {
            versions.delete(versionId);
          }
          writeHistoryDoc(written, empty);
        });
        readWritten(kind, nodeId, docId);
      },
      { write: true }
    );
  };

  const removeOrphans = async (): Promise<number> => {
    await assertOwner();
    return 0;
  };

  return { hydrate, update, removeOrphans, replaceUnreadable };
}
