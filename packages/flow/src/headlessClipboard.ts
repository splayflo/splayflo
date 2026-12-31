import * as Y from "@splayflo/sync/document";
import { generateKeyBetween } from "fractional-indexing";
import { fillElementMap } from "./canvasDoc/fillElementMap";
import { readCanvasSnapshot } from "./canvasDoc/readCanvasSnapshot";
import type { FieldClassifier } from "./canvasDoc/types";
import { collectCanvasSelection } from "./clipboard/collectCopyPayload/collectCanvasSelection";
import { isFlowClipboardPayload } from "./clipboard/isFlowClipboardPayload/isFlowClipboardPayload";
import { planPaste } from "./clipboard/planPaste/planPaste";
import type { PasteRegistry } from "./clipboard/types";
import type {
  ClipboardCanvas,
  ClipboardCatalog,
  ClipboardContents,
} from "./headless.d";
import { appendLlmHistoryVersion } from "./llmHistory/appendLlmHistoryVersion";
import { createEmptyLlmHistory } from "./llmHistory/createEmptyLlmHistory";
import { isFlowLlmHistoryRecord } from "./llmHistory/isFlowLlmHistoryRecord";
import { appendTextEditorHistoryVersion } from "./textEditorHistory/appendTextEditorHistoryVersion";
import { createEmptyTextEditorHistory } from "./textEditorHistory/createEmptyTextEditorHistory";
import { isFlowTextEditorHistoryRecord } from "./textEditorHistory/isFlowTextEditorHistoryRecord";

function nextRank(map: Y.Map<Y.Map<unknown>>) {
  const ranks = [...map.values()]
    .flatMap((n) => {
      const r = n.get("rank");
      return typeof r === "string" ? [r] : [];
    })
    .sort();
  return generateKeyBetween(ranks.at(-1) ?? null, null);
}
export function readClipboard(value: unknown) {
  return isFlowClipboardPayload(value) ? value : null;
}
function canvasRegistry(catalog: ClipboardCatalog) {
  const cards = new Map(catalog.cards.map((c) => [c.kind, c]));
  const classifier: FieldClassifier = {
    fragmentKeysOf: (n) => cards.get(n.type ?? "")?.fragments ?? [],
    isLocalDataKey: (n, k) =>
      cards.get(n.type ?? "")?.localKeys.includes(k) === true,
  };
  const registry: PasteRegistry = {
    definitions: new Map(
      [...cards.values()].map((card) => [
        card.kind,
        {
          inputs: card.inputs.map((p) => p.handle),
          sizing: card.width || card.height ? undefined : "hint",
          initialWidth: card.sizeHint.width || undefined,
          initialHeight: card.sizeHint.height || undefined,
        },
      ])
    ),
    targetHandleAliases: catalog.targetHandleAliases,
    removedSourceHandles: new Set(catalog.removedSourceHandles),
    isValidConnection: (source, handle, target, input, context) =>
      catalog.connects(source, handle, target, input, context?.sourceData),
  };
  return { registry, classifier };
}
export function copyCanvasSelection(
  ctx: ClipboardCanvas,
  catalog: ClipboardCatalog,
  ids: string[]
) {
  const { classifier } = canvasRegistry(catalog);
  const snapshot = readCanvasSnapshot(ctx.doc, classifier, ctx.readPrompt);
  const selected = new Set(ids);
  if (
    !ids.length ||
    selected.size !== ids.length ||
    ids.some((id) => !ctx.doc.getMap("nodes").has(id))
  ) {
    return null;
  }
  let unreadable = false;
  const copied = collectCanvasSelection(
    snapshot.nodes.map((n) => ({ ...n, selected: selected.has(n.id) })),
    snapshot.edges,
    (id) => {
      const h = ctx.history("llm", id);
      if (h.kind === "absent") {
        return createEmptyLlmHistory(ctx.canvasId, id, 0);
      }
      if (h.kind === "present" && isFlowLlmHistoryRecord(h.record)) {
        return h.record;
      }
      unreadable = true;
      return null;
    },
    (id) => {
      const h = ctx.history("text", id);
      if (h.kind === "absent") {
        return null;
      }
      if (h.kind === "present" && isFlowTextEditorHistoryRecord(h.record)) {
        return h.record;
      }
      unreadable = true;
      return null;
    }
  );
  return !unreadable && copied ? copied.payload : null;
}
export function pasteCanvasSelection(
  ctx: ClipboardCanvas,
  catalog: ClipboardCatalog,
  contents: ClipboardContents,
  point?: { x: number; y: number }
) {
  const payload = readClipboard(contents);
  if (!payload) {
    return { kind: "refused", code: "invalid_clipboard" };
  }
  const { registry, classifier } = canvasRegistry(catalog);
  const roots = payload.nodes.filter((n) => !n.parentId);
  if (!roots.length) {
    return { kind: "refused", code: "empty_clipboard" };
  }
  const x = Math.min(...roots.map((n) => n.position.x)),
    y = Math.min(...roots.map((n) => n.position.y));
  const result = planPaste({
    payload,
    currentNodes: [],
    currentEdges: [],
    registry,
    n: point ? 0 : 1,
    rescueDelta: point ? { x: point.x - x, y: point.y - y } : { x: 0, y: 0 },
    visibleFlowRect: { x, y, width: 1, height: 1 },
    idFactory: () => crypto.randomUUID(),
    now: Date.now,
  });
  if (result.skippedNodes || result.skippedEdges) {
    return { kind: "refused", code: "incompatible_clipboard" };
  }
  const nodes = ctx.doc.getMap<Y.Map<unknown>>("nodes"),
    edges = ctx.doc.getMap<Y.Map<unknown>>("edges");
  for (const node of result.pastedNodes) {
    const map = new Y.Map<unknown>();
    const rank = nextRank(nodes);
    nodes.set(node.id, map);
    fillElementMap(map, "node", node, rank, classifier, ctx.writePrompt);
  }
  for (const edge of result.pastedEdges) {
    const map = new Y.Map<unknown>();
    const rank = nextRank(edges);
    edges.set(edge.id, map);
    fillElementMap(map, "edge", edge, rank, classifier);
  }
  const at = Date.now();
  if (
    !ctx.saveGraph(
      at,
      result.pastedNodes.map((n) => n.id)
    )
  ) {
    throw new Error("Could not save pasted graph");
  }
  for (const h of result.histories) {
    const llm = h.kind === "llm";
    const history = llm
      ? appendLlmHistoryVersion(
          createEmptyLlmHistory(ctx.canvasId, h.nodeId, at),
          { ...h.version, id: h.versionId, updatedAt: at }
        ).record
      : appendTextEditorHistoryVersion(
          createEmptyTextEditorHistory(ctx.canvasId, h.nodeId, at),
          {
            id: h.versionId,
            markdown: h.version.markdown,
            createdAt: at,
            updatedAt: at,
            parentVersionId: null,
            origin: { type: "manual" },
          }
        ).record;
    if (!ctx.saveHistory(llm ? "llm" : "text", h.nodeId, history)) {
      throw new Error("Could not save pasted history");
    }
  }
  return {
    kind: "saved",
    nodes: result.pastedNodes.map((n) => n.id),
    edges: result.pastedEdges.map((e) => e.id),
  };
}
