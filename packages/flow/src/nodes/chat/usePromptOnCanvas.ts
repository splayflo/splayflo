import { useMotionReduced } from "@splayflo/uikit";
import { useNodesData, useReactFlow, useStoreApi } from "@xyflow/react";
import * as React from "react";
import { useCanvasDoc } from "@/canvasDoc/useCanvasDoc";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { STRUCTURE_SCOPE } from "@/canvasHistory/scopePresets";
import { SHOW_CASCADE_BLOCK_MS } from "@/editor/components/FlowEditor/constants";
import { useFlowCanvasId } from "@/editor/FlowCanvasContext";
import { useCanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import { getSourceLabel } from "@/nodes/getSourceLabel/getSourceLabel";
import { useFlowRegistry } from "@/registry/FlowRegistryContext";
import { useOptionalCanvasLease } from "@/storage/CanvasLeaseContext";
import { createMemoryHistories } from "@/storage/memory/createMemoryHistories";
import { appendTextEditorHistoryVersion } from "@/textEditorHistory/appendTextEditorHistoryVersion";
import { createEmptyTextEditorHistory } from "@/textEditorHistory/createEmptyTextEditorHistory";
import { findMostRecentImportedVersion } from "@/textEditorHistory/findMostRecentImportedVersion";
import { selectedTextEditorHistoryVersion } from "@/textEditorHistory/selectedTextEditorHistoryVersion";
import type { FlowTextEditorVersionOrigin } from "@/textEditorHistory/types";
import { createFlowNode } from "@/utils/createFlowNode";
import { findFreeSpotBeside } from "@/utils/findFreeSpotBeside/findFreeSpotBeside";
import { nodeSize } from "@/utils/nodeSize/nodeSize";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { viewportShowingRect } from "@/utils/viewportShowingRect/viewportShowingRect";
import { CHAT_PROMPT_HANDLE, PUT_ON_CANVAS_VIEW_MARGIN_PX } from "./constants";
import { promptRevisionKey } from "./promptRevisionKey";
import { readChatNodeData } from "./readChatNodeData";
import type { ChatNodeConfig, CollectedPromptBlock } from "./types";
import { useLinkedBlockIds } from "./useLinkedBlockIds/useLinkedBlockIds";

const HISTORY_FAILED = "Could not save the prompt's version history";
const UPDATE_FAILED = "Could not add the prompt as a new version";

type ImportOrigin = Extract<FlowTextEditorVersionOrigin, { type: "import" }>;

export type PromptOnCanvas = {
  /** The text node the block went to, while that node is on the canvas. */
  linkedNode(blockId: string): string | null;
  /** A new text editor beside the chat holding the latest revision: one undo step. */
  put(block: CollectedPromptBlock): Promise<void>;
  /** The latest revision as the next version of `nodeId`; not an undo step. */
  update(block: CollectedPromptBlock, nodeId: string): Promise<void>;
};

/**
 * Put on canvas and Update for a chat's prompt blocks (spec, "Put on
 * canvas"). A version's origin is an `import` from the chat node's
 * `chat-prompt` handle; no wire carries that handle, so the text editor's
 * own import path never fires for it.
 */
export function usePromptOnCanvas(
  chatNodeId: string,
  config: ChatNodeConfig<string>
): PromptOnCanvas {
  const reactFlow = useReactFlow();
  const store = useStoreApi();
  const reduced = useMotionReduced();
  const registry = useFlowRegistry();
  const history = useCanvasHistory();
  const canvasDoc = useCanvasDoc();
  const writerStatus = useCanvasWriterStatus();
  const canvasId = useFlowCanvasId();
  const lease = useOptionalCanvasLease();
  const histories = React.useMemo(
    () => lease?.histories ?? createMemoryHistories(canvasId),
    [canvasId, lease]
  );
  const links = readChatNodeData(useNodesData(chatNodeId)?.data).promptLinks;
  const linked = useLinkedBlockIds(links, config.textEditorKind);
  // A press while the first one still writes its version adds nothing.
  const placing = React.useRef(new Set<string>());

  const importOrigin = (blockId: string, messageId: string): ImportOrigin => {
    const chat = reactFlow.getNode(chatNodeId);
    return {
      type: "import",
      sourceNodeId: chatNodeId,
      sourceHandle: CHAT_PROMPT_HANDLE,
      sourceRevisionKey: promptRevisionKey(blockId, messageId),
      sourceLabel: chat ? getSourceLabel(chat) : config.title,
    };
  };

  /** The links as the canvas document holds them now; the store's with no document attached. */
  const storedLinks = (): Readonly<Record<string, string>> => {
    const value =
      canvasDoc.$doc.get() === null
        ? reactFlow.getNode(chatNodeId)?.data.promptLinks
        : canvasDoc.dataValue(chatNodeId, "promptLinks");
    return readChatNodeData({ promptLinks: value }).promptLinks;
  };

  const put = async (block: CollectedPromptBlock): Promise<void> => {
    const latest = block.revisions.at(-1);
    const definition = registry.definitions.get(config.textEditorKind);
    if (
      writerStatus !== "owner" ||
      latest === undefined ||
      definition === undefined ||
      placing.current.has(block.id)
    ) {
      return;
    }
    placing.current.add(block.id);
    try {
      const nodeId = crypto.randomUUID();
      const now = Date.now();
      const record = appendTextEditorHistoryVersion(
        createEmptyTextEditorHistory(canvasId, nodeId, now),
        {
          id: crypto.randomUUID(),
          markdown: latest.body,
          createdAt: now,
          parentVersionId: null,
          origin: importOrigin(block.id, latest.messageId),
          updatedAt: now,
        }
      ).record;
      // Before the node exists, as the text file importer does: a mounted
      // editor hydrates from storage and would publish an empty history
      // over one written later.
      try {
        await histories.update("textEditor", nodeId, () => record);
      } catch (error) {
        // The editor still opens with the text: it seeds its own first
        // version from the node value when storage holds none.
        console.error("flow: the prompt's version could not be saved", error);
        config.notify(HISTORY_FAILED);
      }
      const chat = reactFlow.getInternalNode(chatNodeId);
      if (chat === undefined) {
        return;
      }
      const created = createFlowNode(definition, nodeId);
      const size = nodeSize(created);
      const position = findFreeSpotBeside(
        { ...chat.internals.positionAbsolute, ...nodeSize(chat) },
        size,
        reactFlow.getNodes()
      );
      history.record(
        "Put on canvas",
        () => {
          reactFlow.setNodes((nodes) =>
            nodes.concat(
              mergeNodeDataPatch(
                { ...created, position },
                { value: latest.body, name: latest.name }
              )
            )
          );
        },
        { scope: STRUCTURE_SCOPE }
      );
      // Outside the step: an undo removes the node, and the link to a node
      // that is gone reads as none.
      reactFlow.updateNodeData(chatNodeId, {
        promptLinks: { ...storedLinks(), [block.id]: nodeId },
      });
      // The spot beside the chat can lie off screen, under the docked panel.
      // A pan is no step: it moves the view, never the node. It is the
      // `camera` pattern: instant under reduce motion.
      const { width, height } = store.getState();
      const view = viewportShowingRect(
        reactFlow.getViewport(),
        { width, height },
        { ...position, ...size },
        PUT_ON_CANVAS_VIEW_MARGIN_PX
      );
      if (view !== null) {
        reactFlow
          .setViewport(view, {
            duration: reduced ? 0 : SHOW_CASCADE_BLOCK_MS,
          })
          .catch(() => undefined);
      }
    } finally {
      placing.current.delete(block.id);
    }
  };

  const update = async (
    block: CollectedPromptBlock,
    nodeId: string
  ): Promise<void> => {
    const latest = block.revisions.at(-1);
    if (writerStatus !== "owner" || latest === undefined) {
      return;
    }
    const origin = importOrigin(block.id, latest.messageId);
    try {
      await histories.update("textEditor", nodeId, (current) => {
        const base =
          current ?? createEmptyTextEditorHistory(canvasId, nodeId, Date.now());
        const recent = findMostRecentImportedVersion(
          base,
          chatNodeId,
          CHAT_PROMPT_HANDLE
        );
        if (
          recent?.origin.type === "import" &&
          recent.origin.sourceRevisionKey === origin.sourceRevisionKey
        ) {
          return current;
        }
        const now = Date.now();
        return appendTextEditorHistoryVersion(base, {
          id: crypto.randomUUID(),
          markdown: latest.body,
          createdAt: now,
          parentVersionId: selectedTextEditorHistoryVersion(base)?.id ?? null,
          origin,
          updatedAt: now,
        }).record;
      });
    } catch (error) {
      console.error("flow: the prompt's new version could not be saved", error);
      config.notify(UPDATE_FAILED);
    }
  };

  return {
    linkedNode: (blockId) =>
      linked.has(blockId) ? (links[blockId] ?? null) : null,
    put,
    update,
  };
}
