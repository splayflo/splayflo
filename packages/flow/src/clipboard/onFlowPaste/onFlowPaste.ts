import {
  clipboardMediaFiles,
  MEDIA_NODE_MAX_CARD_HEIGHT_PX,
  MEDIA_NODE_WIDTH_PX,
} from "@splayflo/uikit";
import type { Edge, Node, ReactFlowInstance, XYPosition } from "@xyflow/react";
import type * as React from "react";
import { ALL_SCOPE } from "@/canvasHistory/scopePresets";
import type { CanvasHistory } from "@/canvasHistory/types";
import { FLOW_CLIPBOARD_MIME } from "@/clipboard/constants";
import { readFlowClipboardMemory } from "@/clipboard/flowClipboardMemory/flowClipboardMemory";
import { isFlowClipboardPayload } from "@/clipboard/isFlowClipboardPayload/isFlowClipboardPayload";
import { planPaste } from "@/clipboard/planPaste/planPaste";
import { rewriteClipboardLlmPayload } from "@/clipboard/rewriteClipboardLlmPayload/rewriteClipboardLlmPayload";
import type { ImportMedia } from "@/editor/components/FlowEditor/useMediaImport/useMediaImport";
import type { FinishCanvasActivity } from "@/editor/createLeavePreparation";
import type { CanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import { appendLlmHistoryVersion } from "@/llmHistory/appendLlmHistoryVersion";
import { completionForLlmHistoryVersion } from "@/llmHistory/completionForLlmHistoryVersion";
import { createEmptyLlmHistory } from "@/llmHistory/createEmptyLlmHistory";
import { needsCatalogForMigration } from "@/nodes/llm/migrateModelRefs";
import type { FlowRegistry } from "@/registry/types";
import type { CanvasHistories } from "@/storage/types";
import {
  clearLlmCompletion,
  publishLlmCompletion,
} from "@/stores/flowLlmCompletions";
import { $modelCatalog } from "@/stores/modelCatalog";
import { appendTextEditorHistoryVersion } from "@/textEditorHistory/appendTextEditorHistoryVersion";
import { createEmptyTextEditorHistory } from "@/textEditorHistory/createEmptyTextEditorHistory";
import { isOverlayTarget } from "@/utils/isOverlayTarget/isOverlayTarget";
import { isTypingTarget } from "@/utils/isTypingTarget/isTypingTarget";

export type FlowClipboardPasteState = {
  n: number;
  rescueDelta?: XYPosition;
  lastFingerprint: string | null;
};

export type FlowClipboardPasteContext = {
  writerStatus: CanvasWriterStatus;
  reactFlow: Pick<
    ReactFlowInstance<Node, Edge>,
    "getNodes" | "getEdges" | "setNodes" | "setEdges" | "screenToFlowPosition"
  >;
  registry: FlowRegistry<Record<string, unknown>>;
  canvasId: string;
  containerRef: React.RefObject<HTMLDivElement | null>;
  n: number;
  rescueDelta?: XYPosition;
  lastFingerprint: string | null;
  setPasteState: (state: FlowClipboardPasteState) => void;
  idFactory: () => string;
  now: () => number;
  /** The open canvas's histories. Each pasted node's first version is
   *  written here before the node is added. */
  histories: CanvasHistories;
  notify?: (message: string) => void;
  importMedia?: ImportMedia;
  beginPaste?: (label: string) => FinishCanvasActivity | null;
  /** Last pointer in client coordinates. Paste events carry none. */
  pointerClient?: XYPosition;
  /**
   * The canvas history recorder. Unrelated to `histories` above, whose
   * records are a node's version history being persisted — this `record` is
   * the recorder function that opens an undo/redo step.
   */
  record: CanvasHistory["record"];
};

export function onFlowPaste(
  event: ClipboardEvent,
  context: FlowClipboardPasteContext
): void {
  if (
    context.writerStatus !== "owner" ||
    isTypingTarget(event.target) ||
    isOverlayTarget(event.target)
  ) {
    return;
  }

  const mediaFiles = clipboardMediaFiles(event.clipboardData);
  const onDropzone =
    event.target instanceof Element &&
    event.target.closest('[data-slot="media-dropzone"]') !== null;

  // The clipboard listener is registered in capture, so it runs before the
  // media node's own handler. Yielding is the only way the node can ever see
  // its files — stopPropagation on the node would be too late by definition.
  if (mediaFiles.length > 0 && onDropzone) {
    return;
  }

  const serialized = event.clipboardData?.getData(FLOW_CLIPBOARD_MIME) ?? "";
  let parsed: unknown = null;
  try {
    parsed = serialized.length > 0 ? JSON.parse(serialized) : null;
  } catch {
    parsed = null;
  }

  if (!isFlowClipboardPayload(parsed) && mediaFiles.length > 0) {
    // Real clipboard content beats the in-tab memory slot, which nothing
    // outside this tab invalidates: copy nodes, copy a screenshot elsewhere,
    // and the slot would otherwise answer with the stale nodes.
    const containerRect = context.containerRef.current?.getBoundingClientRect();
    if (containerRect === undefined || context.importMedia === undefined) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const originClient = context.pointerClient ?? {
      x: containerRect.left + containerRect.width / 2,
      y: containerRect.top + containerRect.height / 2,
    };
    const pointer = context.reactFlow.screenToFlowPosition(originClient);
    context.importMedia({
      files: mediaFiles,
      origin: {
        x: pointer.x - MEDIA_NODE_WIDTH_PX / 2,
        y: pointer.y - MEDIA_NODE_MAX_CARD_HEIGHT_PX / 2,
      },
    });
    return;
  }

  const payload = isFlowClipboardPayload(parsed)
    ? parsed
    : readFlowClipboardMemory();
  if (payload === null) {
    return;
  }

  const fingerprint = JSON.stringify(payload);
  if (fingerprint === undefined) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();

  const catalog = $modelCatalog.get();
  if (
    payload.nodes.some(
      (node) =>
        needsCatalogForMigration(node) &&
        (catalog.isLoading ||
          (catalog.defaultHost === undefined && Boolean(node.data.model)))
    )
  ) {
    context.notify?.(
      "Paste these older nodes again once the model catalog is available."
    );
    return;
  }

  const finish = context.beginPaste?.("the canvas paste");
  if (finish === null) {
    return;
  }

  // biome-ignore lint/complexity/noVoid: paste persistence is intentionally detached from the DOM event
  void (async () => {
    const containerRect = context.containerRef.current?.getBoundingClientRect();
    if (containerRect === undefined) {
      return;
    }

    const topLeft = context.reactFlow.screenToFlowPosition({
      x: containerRect.left,
      y: containerRect.top,
    });
    const bottomRight = context.reactFlow.screenToFlowPosition({
      x: containerRect.right,
      y: containerRect.bottom,
    });
    const visibleFlowRect = {
      x: topLeft.x,
      y: topLeft.y,
      width: bottomRight.x - topLeft.x,
      height: bottomRight.y - topLeft.y,
    };
    const isNewPayload = fingerprint !== context.lastFingerprint;
    const repetition = isNewPayload ? 1 : context.n;
    const rescueDelta = isNewPayload ? undefined : context.rescueDelta;
    const currentNodes = context.reactFlow.getNodes();
    const currentEdges = context.reactFlow.getEdges();
    const payloadForPlan = rewriteClipboardLlmPayload(
      payload,
      catalog.models,
      catalog.defaultHost
    );
    const result = planPaste({
      payload: payloadForPlan,
      currentNodes,
      currentEdges,
      registry: context.registry,
      n: repetition,
      visibleFlowRect,
      idFactory: context.idFactory,
      now: context.now,
      rescueDelta,
    });
    const pastedNodeCount = result.nodes.filter(
      (node) => node.selected === true
    ).length;
    if (pastedNodeCount === 0) {
      context.notify?.(
        result.skippedNodes >= payload.nodes.length
          ? "Nothing on the clipboard can be pasted here"
          : "Some nodes could not be pasted on this canvas"
      );
      return;
    }

    for (const history of result.histories) {
      if (history.kind === "llm") {
        const timestamp = context.now();
        const appended = appendLlmHistoryVersion(
          createEmptyLlmHistory(context.canvasId, history.nodeId, timestamp),
          {
            id: history.versionId,
            text: history.version.text,
            startedAt: history.version.startedAt,
            finishedAt: history.version.finishedAt,
            updatedAt: timestamp,
            ...(history.version.media === undefined
              ? {}
              : { media: history.version.media }),
            ...(history.version.audioTakes === undefined
              ? {}
              : { audioTakes: history.version.audioTakes }),
            gen: history.version.gen,
          }
        );
        if (appended.version === null) {
          continue;
        }
        await context.histories.update(
          "llm",
          history.nodeId,
          () => appended.record
        );
        if (history.version.media === undefined) {
          publishLlmCompletion(
            completionForLlmHistoryVersion(history.nodeId, appended.version)
          );
        } else {
          clearLlmCompletion(history.nodeId);
        }
        continue;
      }

      const timestamp = context.now();
      const appended = appendTextEditorHistoryVersion(
        createEmptyTextEditorHistory(
          context.canvasId,
          history.nodeId,
          timestamp
        ),
        {
          id: history.versionId,
          markdown: history.version.markdown,
          createdAt: timestamp,
          parentVersionId: null,
          origin: { type: "manual" },
          updatedAt: timestamp,
        }
      );
      await context.histories.update(
        "textEditor",
        history.nodeId,
        () => appended.record
      );
    }

    context.record(
      "Paste",
      () => {
        context.reactFlow.setNodes((nodes) => [
          ...nodes.map((node) =>
            node.selected ? { ...node, selected: false } : node
          ),
          ...result.pastedNodes,
        ]);
        context.reactFlow.setEdges((edges) => [
          ...edges.map((edge) =>
            edge.selected ? { ...edge, selected: false } : edge
          ),
          ...result.pastedEdges,
        ]);
      },
      { scope: ALL_SCOPE }
    );
    context.setPasteState({
      n: repetition + 1,
      rescueDelta: result.rescueDelta,
      lastFingerprint: fingerprint,
    });
    if (result.skippedNodes > 0) {
      context.notify?.("Some nodes could not be pasted on this canvas");
    }
  })().then(
    () => finish?.(),
    () =>
      finish?.(
        new Error(
          "Could not save the pasted nodes. Paste them again before updating."
        )
      )
  );
}
