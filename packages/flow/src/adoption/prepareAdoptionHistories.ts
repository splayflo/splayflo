import type { Node } from "@xyflow/react";
import type { FlowChatHistoryRecord } from "@/chatHistory/types";
import { compactLlmHistoryVersions } from "@/llmHistory/compactLlmHistoryVersions";
import type { FlowLlmHistoryRecord } from "@/llmHistory/types";
import { dropMismatchedLlmHistoryVersions } from "@/nodes/llm/dropMismatchedLlmHistoryVersions";
import { TEXT_EDITOR_KIND } from "@/nodes/textEditor/constants";
import type { FlowNodeSpec } from "@/registry/types";
import { isReadableHistoryRecord } from "@/storage/local/histories/isReadableHistoryRecord";
import { appendTextEditorHistoryVersion } from "@/textEditorHistory/appendTextEditorHistoryVersion";
import { createEmptyTextEditorHistory } from "@/textEditorHistory/createEmptyTextEditorHistory";
import type { FlowTextEditorHistoryRecord } from "@/textEditorHistory/types";
import { getNodeKind } from "@/utils/getNodeKind";
import type { PreparedCanvas, RawHistoryRecords } from "./types";

type PrepareAdoptionHistoriesOptions = {
  /** The id the canvas is adopted under: every record carried names it. */
  canvasId: string;
  /**
   * The id the records were stored under: `LegacyCanvas.canvasId` for a
   * move, the manifest's `canvasId` for an import.
   */
  sourceCanvasId: string;
  /** Where a node's kind declares the modality of its LLM history. */
  registry: {
    definitions: ReadonlyMap<
      string,
      Pick<FlowNodeSpec<Record<string, unknown>>, "llmHistoryModality">
    >;
  };
  /** The time a repair or a seed writes. */
  now: number;
};

/**
 * A canvas's history records made ready for adoption, over its prepared
 * nodes (sync spec §7, `prepareCanvasForAdoption`): what the history hooks
 * of an owner's open would do to them, done once, outside any editor.
 *
 * - A record whose node is not among `nodes` is an orphan, which opening as
 *   owner removes today, readable or not: it is neither carried nor listed.
 * - A record is read as the local kind reads it: today's validator, the
 *   `canvasId` it names matching `sourceCanvasId`, and the `nodeId` it names
 *   matching its key (`isReadableHistoryRecord`). One that fails
 *   is listed in `unreadable` and not carried. A valid record is carried
 *   under `canvasId`, so a move under a new id rewrites it here, once.
 * - A chat record is read the same way and carried under `canvasId`, with no
 *   repair and no seed: a conversation keeps every message, and a chat node
 *   with no record starts with none.
 * - A valid LLM record gets `useLlmHistory`'s repair with the modality its
 *   node's kind declares (`llmHistoryModality`); a kind that declares none
 *   carries its record unrepaired.
 * - A text editor whose `data.value` is not blank, with no readable record or
 *   one with no versions, gets `useTextEditorHistory`'s seed: its value as
 *   the first version. An unreadable record's seed stands in for it, carried
 *   only if the caller adopts after the person said yes.
 *
 * Inputs are not changed.
 */
export function prepareAdoptionHistories(
  nodes: readonly Node[],
  records: RawHistoryRecords,
  { canvasId, sourceCanvasId, registry, now }: PrepareAdoptionHistoriesOptions
): Pick<PreparedCanvas, "histories" | "unreadable"> {
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  // Maps, not plain objects: a node id such as `constructor` or `__proto__`
  // would read or write an Object built-in through a plain object's keys.
  const llm = new Map<string, FlowLlmHistoryRecord>();
  const textEditor = new Map<string, FlowTextEditorHistoryRecord>();
  const chat = new Map<string, FlowChatHistoryRecord>();
  const unreadable: PreparedCanvas["unreadable"] = [];

  for (const [nodeId, value] of Object.entries(records.llm)) {
    const node = nodesById.get(nodeId);
    if (node === undefined) {
      continue;
    }
    if (!isReadableHistoryRecord("llm", value, sourceCanvasId, nodeId)) {
      unreadable.push({ kind: "llm", nodeId });
      continue;
    }
    const record = { ...value, canvasId };
    const kind = getNodeKind(node);
    const modality =
      kind === undefined
        ? undefined
        : registry.definitions.get(kind)?.llmHistoryModality;
    llm.set(
      nodeId,
      modality === undefined
        ? record
        : compactLlmHistoryVersions(
            dropMismatchedLlmHistoryVersions(record, modality, now),
            now
          )
    );
  }

  for (const [nodeId, value] of Object.entries(records.textEditor)) {
    if (!nodesById.has(nodeId)) {
      continue;
    }
    if (isReadableHistoryRecord("textEditor", value, sourceCanvasId, nodeId)) {
      textEditor.set(nodeId, { ...value, canvasId });
    } else {
      unreadable.push({ kind: "textEditor", nodeId });
    }
  }

  for (const [nodeId, value] of Object.entries(records.chat)) {
    if (!nodesById.has(nodeId)) {
      continue;
    }
    if (isReadableHistoryRecord("chat", value, sourceCanvasId, nodeId)) {
      chat.set(nodeId, { ...value, canvasId });
    } else {
      unreadable.push({ kind: "chat", nodeId });
    }
  }

  for (const node of nodes) {
    const value = node.data.value;
    if (
      getNodeKind(node) !== TEXT_EDITOR_KIND ||
      typeof value !== "string" ||
      value.trim().length === 0
    ) {
      continue;
    }
    const base =
      textEditor.get(node.id) ??
      createEmptyTextEditorHistory(canvasId, node.id, now);
    if (base.versions.length > 0) {
      continue;
    }
    textEditor.set(
      node.id,
      appendTextEditorHistoryVersion(base, {
        id: crypto.randomUUID(),
        markdown: value,
        createdAt: now,
        parentVersionId: null,
        origin: { type: "manual" },
        updatedAt: now,
      }).record
    );
  }

  // `Object.fromEntries` defines each key as an own property, `__proto__`
  // too, where an assignment would set the object's prototype.
  return {
    histories: {
      llm: Object.fromEntries(llm),
      textEditor: Object.fromEntries(textEditor),
      chat: Object.fromEntries(chat),
    },
    unreadable,
  };
}
