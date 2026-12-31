import { collectMediaReferences, type SyncHistoryRecord } from "@splayflo/sync";
import * as Y from "@splayflo/sync/document";
import { readAgentPromptMarkdown } from "./graph/agentPromptCodec";
import { dataOf, nodesOf, ordered, wiresOf } from "./graph/graphState";
import type { AgentCanvasRead } from "./types";

/** The same manifest and history keys the editor reads from a folder export. */
export function exportAgentCanvas(
  ctx: AgentCanvasRead,
  origin: string,
  file: (id: string) => { mediaType: string; byteLength: number } | undefined
) {
  const { doc, title } = ctx.graph;
  const canvasId = ctx.canvas.canvasId;
  const histories = {
    llm: new Map<string, SyncHistoryRecord>(),
    chat: new Map<string, SyncHistoryRecord>(),
    text: new Map<string, SyncHistoryRecord>(),
  };
  const nodes = ordered(nodesOf(doc)).map(([id, node]) => {
    const fields = dataOf(node);
    const data = Object.fromEntries(
      [...(fields ?? [])]
        .filter(([key]) => key !== "draft")
        .map(([key, v]) => [
          key,
          v instanceof Y.XmlFragment
            ? readAgentPromptMarkdown(v)
            : v instanceof Y.AbstractType
              ? v.toJSON()
              : v,
        ])
    );
    for (const kind of ["llm", "chat", "text"] as const) {
      const result = ctx.tx.readHistory(kind, id);
      if (result.kind === "unreadable") {
        throw new Error("Unreadable card history");
      }
      if (result.kind === "present") {
        histories[kind].set(
          "canvas:" +
            encodeURIComponent(canvasId) +
            ":node:" +
            encodeURIComponent(id),
          result.record
        );
      }
    }
    const { rank: _rank, ...props } = node.toJSON();
    return { ...props, id, data };
  });
  const edges = ordered(wiresOf(doc)).map(([id, map]) => {
    const { rank: _rank, ...props } = map.toJSON();
    return { ...props, id };
  });
  const snapshot = { nodes, edges, viewport: null };
  const llmHistories = Object.fromEntries(histories.llm),
    textEditorHistories = Object.fromEntries(histories.text),
    chatHistories = Object.fromEntries(histories.chat);
  const media: { assetId: string; file: string; type: string; size: number }[] =
      [],
    missing: string[] = [];
  for (const assetId of collectMediaReferences([
    snapshot,
    llmHistories,
    textEditorHistories,
    chatHistories,
  ])) {
    const f = file(assetId);
    if (f) {
      media.push({
        assetId,
        file: `${assetId}.${f.mediaType.split("/")[1]?.split(";")[0] ?? "bin"}`,
        type: f.mediaType,
        size: f.byteLength,
      });
    } else {
      missing.push(assetId);
    }
  }
  return {
    format: "muse-canvas-export/1",
    origin,
    exportedAt: new Date().toISOString(),
    canvasId,
    name: title,
    snapshot,
    llmHistories,
    textEditorHistories,
    chatHistories,
    media,
    missing,
  };
}
