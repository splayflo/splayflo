import { createEmptyChatHistory } from "@/chatHistory/createEmptyChatHistory";
import { isFlowChatHistoryRecord } from "@/chatHistory/isFlowChatHistoryRecord";
import { createEmptyLlmHistory } from "@/llmHistory/createEmptyLlmHistory";
import { isFlowLlmHistoryRecord } from "@/llmHistory/isFlowLlmHistoryRecord";
import { HistoryUnreadableError } from "@/storage/errors";
import type {
  CanvasHistories,
  HistoryKind,
  HistoryRecordOf,
  Read,
  RecordQueue,
} from "@/storage/types";
import { publishFlowChatHistory } from "@/stores/flowChatHistories";
import { publishFlowLlmHistory } from "@/stores/flowLlmHistories";
import { publishFlowTextEditorHistory } from "@/stores/flowTextEditorHistories";
import { createEmptyTextEditorHistory } from "@/textEditorHistory/createEmptyTextEditorHistory";
import { isFlowTextEditorHistoryRecord } from "@/textEditorHistory/isFlowTextEditorHistoryRecord";
import { deleteChatHistory } from "./deleteChatHistory";
import { deleteLlmHistory } from "./deleteLlmHistory";
import { deleteOrphanChatHistories } from "./deleteOrphanChatHistories";
import { deleteOrphanLlmHistories } from "./deleteOrphanLlmHistories";
import { deleteOrphanTextEditorHistories } from "./deleteOrphanTextEditorHistories";
import { deleteTextEditorHistory } from "./deleteTextEditorHistory";
import { historyQueueKey } from "./historyQueueKey";
import { readChatHistory } from "./readChatHistory";
import { readLlmHistory } from "./readLlmHistory";
import { readTextEditorHistory } from "./readTextEditorHistory";
import { writeChatHistory } from "./writeChatHistory";
import { writeLlmHistory } from "./writeLlmHistory";
import { writeTextEditorHistory } from "./writeTextEditorHistory";

type HistoryIo<K extends HistoryKind> = {
  read: (canvasId: string, nodeId: string) => Promise<Read<HistoryRecordOf<K>>>;
  write: (record: HistoryRecordOf<K>) => Promise<void>;
  isRecord: (value: unknown) => value is HistoryRecordOf<K>;
  /** Deletes the stored record. */
  remove: (canvasId: string, nodeId: string) => Promise<void>;
  /** Puts a record in the kind's on-screen copy. */
  publish: (record: HistoryRecordOf<K>) => void;
  /** What a node with no stored history shows. */
  empty: (
    canvasId: string,
    nodeId: string,
    updatedAt: number
  ) => HistoryRecordOf<K>;
};

/** One entry per kind, so `HISTORY_IO[kind]` is typed by the kind it reads. */
const HISTORY_IO: { [K in HistoryKind]: HistoryIo<K> } = {
  llm: {
    read: readLlmHistory,
    write: writeLlmHistory,
    isRecord: isFlowLlmHistoryRecord,
    remove: deleteLlmHistory,
    publish: publishFlowLlmHistory,
    empty: createEmptyLlmHistory,
  },
  textEditor: {
    read: readTextEditorHistory,
    write: writeTextEditorHistory,
    isRecord: isFlowTextEditorHistoryRecord,
    remove: deleteTextEditorHistory,
    publish: publishFlowTextEditorHistory,
    empty: createEmptyTextEditorHistory,
  },
  chat: {
    read: readChatHistory,
    write: writeChatHistory,
    isRecord: isFlowChatHistoryRecord,
    remove: deleteChatHistory,
    publish: publishFlowChatHistory,
    empty: createEmptyChatHistory,
  },
};

/**
 * The local kind's histories for one canvas session. Every read and write of
 * a record runs in that record's queue, so two changes to one record never
 * interleave. `assertOwner` comes from the session: it resolves while the
 * lease is owner and rejects otherwise.
 *
 * A record that fails validation reads as unreadable: `update` refuses it
 * and `replaceUnreadable` is the only thing that removes it (D12).
 *
 * Storage owns the on-screen copies (`$flowLlmHistories`,
 * `$flowTextEditorHistories`, `$flowChatHistories`): `hydrate` publishes what it read, `update`
 * publishes what it wrote, and nothing is published once the lease is
 * released (`isLive`), so a late write never reaches the next canvas's copy.
 */
export function createLocalHistories(input: {
  canvasId: string;
  queue: RecordQueue;
  assertOwner: () => Promise<void>;
  isLive: () => boolean;
  now: () => number;
}): CanvasHistories {
  const { canvasId, queue, assertOwner, isLive, now } = input;
  // An unreadable record is logged once per lease: the legacy hydrate and
  // the node's own hook both read it at open.
  const loggedUnreadable = new Set<string>();

  const hydrate = <K extends HistoryKind>(
    kind: K,
    nodeId: string
  ): Promise<Read<HistoryRecordOf<K>>> =>
    queue.run(
      historyQueueKey(canvasId, nodeId, kind),
      async (): Promise<Read<HistoryRecordOf<K>>> => {
        const io = HISTORY_IO[kind];
        const read = await io.read(canvasId, nodeId);
        const key = historyQueueKey(canvasId, nodeId, kind);
        if (read.kind === "unreadable" && !loggedUnreadable.has(key)) {
          loggedUnreadable.add(key);
          console.warn(
            `flow: the ${kind} history of node ${nodeId} on canvas ${canvasId} could not be read: ${read.reason}`
          );
        }
        if (isLive()) {
          if (read.kind === "present") {
            io.publish(read.value);
          } else if (read.kind === "absent") {
            io.publish(io.empty(canvasId, nodeId, now()));
          }
        }
        return read;
      }
    );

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
        const io = HISTORY_IO[kind];
        const read = await io.read(canvasId, nodeId);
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
        await io.write(next);
        if (isLive()) {
          io.publish(next);
        }
        return next;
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
        const io = HISTORY_IO[kind];
        const read = await io.read(canvasId, nodeId);
        if (read.kind !== "unreadable") {
          return;
        }
        console.warn(
          `flow: deleting the unreadable ${kind} history of node ${nodeId} on canvas ${canvasId}: ${read.reason}`
        );
        await io.remove(canvasId, nodeId);
        if (isLive()) {
          io.publish(io.empty(canvasId, nodeId, now()));
        }
      },
      { write: true }
    );
  };

  const removeOrphans = async (
    liveNodeIds: ReadonlySet<string>,
    before: number
  ): Promise<number> => {
    await assertOwner();
    const llm = await deleteOrphanLlmHistories({
      canvasId,
      liveNodeIds,
      before,
      runForRecord: (nodeId, task) =>
        queue.run(historyQueueKey(canvasId, nodeId, "llm"), task),
    });
    const textEditor = await deleteOrphanTextEditorHistories({
      canvasId,
      liveNodeIds,
      before,
      runForRecord: (nodeId, task) =>
        queue.run(historyQueueKey(canvasId, nodeId, "textEditor"), task),
    });
    const chat = await deleteOrphanChatHistories({
      canvasId,
      liveNodeIds,
      before,
      runForRecord: (nodeId, task) =>
        queue.run(historyQueueKey(canvasId, nodeId, "chat"), task),
    });
    return llm + textEditor + chat;
  };

  return { hydrate, update, removeOrphans, replaceUnreadable };
}
