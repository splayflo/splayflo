import {
  type ClipboardCanvas,
  type ClipboardCatalog,
  type ClipboardContents,
  copyCanvasSelection,
  pasteCanvasSelection,
} from "@splayflo/flow/headless";
import type { AgentCanvasRead } from "../types";
import { agentCard, agentCards, catalogConnection } from "./agentCatalog";
import {
  readAgentPromptMarkdown,
  writeAgentPromptMarkdown,
} from "./agentPromptCodec";
import aliases from "./musePasteAliases.json";
import { nameAgentCopies } from "./nameAgentCopies";

const catalog: ClipboardCatalog = {
  cards: [...agentCards.values()],
  ...aliases,
  connects: (source, handle, target, input, data) =>
    catalogConnection(source, handle, target, input, data) ||
    (source === "select" &&
      typeof input === "string" &&
      handle?.startsWith("select-item:") === true &&
      agentCard(source)?.dynamicTargets?.includes(`${target}/${input}`) ===
        true),
};
function canvas(ctx: AgentCanvasRead): ClipboardCanvas {
  return {
    doc: ctx.graph.doc,
    canvasId: ctx.canvas.canvasId,
    history: (kind, id) => ctx.tx.readHistory(kind, id),
    saveGraph: (at, ids) => {
      nameAgentCopies(ctx.graph.doc, ids);
      return ctx.tx.writeCanvas(at, true);
    },
    saveHistory: (kind, id, h) => ctx.tx.writeImportedHistory(kind, id, h),
    readPrompt: readAgentPromptMarkdown,
    writePrompt: writeAgentPromptMarkdown,
  };
}
export const copyAgentSelection = (ctx: AgentCanvasRead, ids: string[]) =>
  copyCanvasSelection(canvas(ctx), catalog, ids);
export const pasteAgentSelection = (
  ctx: AgentCanvasRead,
  payload: ClipboardContents,
  point?: { x: number; y: number }
) => pasteCanvasSelection(canvas(ctx), catalog, payload, point);
