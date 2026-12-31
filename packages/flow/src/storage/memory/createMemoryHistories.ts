import { createEmptyChatHistory } from "@/chatHistory/createEmptyChatHistory";
import { createEmptyLlmHistory } from "@/llmHistory/createEmptyLlmHistory";
import type {
  CanvasHistories,
  HistoryKind,
  HistoryRecordOf,
  Read,
} from "@/storage/types";
import {
  flowChatHistoryFor,
  publishFlowChatHistory,
} from "@/stores/flowChatHistories";
import {
  flowLlmHistoryFor,
  publishFlowLlmHistory,
} from "@/stores/flowLlmHistories";
import {
  flowTextEditorHistoryFor,
  publishFlowTextEditorHistory,
} from "@/stores/flowTextEditorHistories";
import { createEmptyTextEditorHistory } from "@/textEditorHistory/createEmptyTextEditorHistory";

type MemoryIo<K extends HistoryKind> = {
  current: (canvasId: string, nodeId: string) => HistoryRecordOf<K> | null;
  publish: (record: HistoryRecordOf<K>) => void;
  empty: (
    canvasId: string,
    nodeId: string,
    updatedAt: number
  ) => HistoryRecordOf<K>;
};

export type MemoryHistorySeeds = {
  [K in HistoryKind]?: Readonly<Record<string, HistoryRecordOf<K>>>;
};

const MEMORY_IO: { [K in HistoryKind]: MemoryIo<K> } = {
  llm: {
    current: flowLlmHistoryFor,
    publish: publishFlowLlmHistory,
    empty: createEmptyLlmHistory,
  },
  textEditor: {
    current: flowTextEditorHistoryFor,
    publish: publishFlowTextEditorHistory,
    empty: createEmptyTextEditorHistory,
  },
  chat: {
    current: flowChatHistoryFor,
    publish: publishFlowChatHistory,
    empty: createEmptyChatHistory,
  },
};

/**
 * The histories of a node rendered outside an editor (Storybook, a node test
 * without a lease). Nothing is stored: the on-screen copy is the only copy,
 * and each mount starts empty unless it receives an explicit public scene seed.
 */
export function createMemoryHistories(
  canvasId: string,
  seeds: MemoryHistorySeeds = {}
): CanvasHistories {
  const hydrate = async <K extends HistoryKind>(
    kind: K,
    nodeId: string
  ): Promise<Read<HistoryRecordOf<K>>> => {
    const io = MEMORY_IO[kind];
    const seed = seeds[kind]?.[nodeId];
    if (seed !== undefined) {
      if (seed.canvasId !== canvasId || seed.nodeId !== nodeId) {
        throw new Error("invalid history seed");
      }
      const record = structuredClone(seed);
      io.publish(record);
      return { kind: "present", value: record };
    }
    io.publish(io.empty(canvasId, nodeId, Date.now()));
    return { kind: "absent" };
  };

  const update = async <K extends HistoryKind>(
    kind: K,
    nodeId: string,
    change: (current: HistoryRecordOf<K> | null) => HistoryRecordOf<K> | null
  ): Promise<HistoryRecordOf<K> | null> => {
    const io = MEMORY_IO[kind];
    const current = io.current(canvasId, nodeId);
    const next = change(current);
    if (next === null || next === current) {
      return current;
    }
    if (next.canvasId !== canvasId || next.nodeId !== nodeId) {
      throw new Error("invalid history record");
    }
    io.publish(next);
    return next;
  };

  return {
    hydrate,
    update,
    replaceUnreadable: async () => undefined,
    removeOrphans: async () => 0,
  };
}
