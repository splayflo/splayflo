import type { SyncHistoryRecord } from "@splayflo/sync";
import { collectPromptBlocks, type GenerationInputRef } from "@splayflo/wire";
import { isRecord } from "@/types/typeguards";
import { agentNodeMedia, normalizeAgentMedia } from "./agentNodeMedia";
import { agentCard } from "./graph/agentCatalog";
import { dataOf, nodesOf, readAgentWires } from "./graph/graphState";
import { noteText } from "./graph/inspectAgentGraph";
import type { AgentCanvasRead } from "./types";

export function agentChatBlocks(ctx: AgentCanvasRead, id: string) {
  const h = ctx.tx.readHistory("chat", id);
  if (h.kind !== "present") {
    return [];
  }
  return chatHistoryBlocks(h.record);
}
export function chatHistoryBlocks(record: SyncHistoryRecord) {
  const messages = [...record.versions]
    .reverse()
    .flatMap((v) =>
      typeof v.role === "string" && typeof v.text === "string"
        ? [{ id: v.id, role: v.role, text: v.text }]
        : []
    );
  return collectPromptBlocks(messages).flatMap((b) => {
    const rev = b.revisions.at(-1);
    return rev?.body.trim()
      ? [
          {
            id: b.id,
            messageId: rev.messageId,
            handle: `chat-prompt:${b.id}`,
            label: rev.name,
            text: rev.body,
            datatype: "markdown",
          },
        ]
      : [];
  });
}
export function selectedAgentOutputs(ctx: AgentCanvasRead, id: string) {
  const card = nodesOf(ctx.graph.doc).get(id),
    picks = card && dataOf(card)?.get("picks");
  const source = readAgentWires(ctx.graph.doc).find(
    (w) => w.target === id && w.targetHandle === "select-in"
  );
  if (!(source && Array.isArray(picks))) {
    return [];
  }
  return picks.flatMap((p) => {
    if (
      !isRecord(p) ||
      p.sourceNodeId !== source.source ||
      p.sourceHandle !== source.sourceHandle ||
      typeof p.socketKey !== "string" ||
      !isRecord(p.item)
    ) {
      return [];
    }
    const file = normalizeAgentMedia(p.item.payload);
    return file?.kind === "image"
      ? [
          {
            handle: `select-item:${encodeURIComponent(p.socketKey)}`,
            label: file.name,
            datatype: "image",
            file,
          },
        ]
      : [];
  });
}
type Output = GenerationInputRef | { kind: "text"; text: string };
export function createAgentOutputs(ctx: AgentCanvasRead) {
  const nodes = nodesOf(ctx.graph.doc),
    wires = readAgentWires(ctx.graph.doc);
  // null means a proven empty socket. An unresolved connected source must propagate through intermediate cards.
  const known = new Map<string, Output | null | undefined>();
  function read(
    id: string,
    handle: string | null,
    ancestors = new Set<string>()
  ): Output | null | undefined {
    const key = JSON.stringify([id, handle]);
    if (ancestors.has(id) || ancestors.size > 128) {
      return undefined;
    }
    if (known.has(key)) {
      return known.get(key);
    }
    const node = nodes.get(id),
      card = agentCard(node?.get("type"));
    if (!(node && card && handle)) {
      return undefined;
    }
    const data = dataOf(node),
      path = new Set([...ancestors, id]);
    const incoming = wires.filter((w) => w.target === id);
    const upstream = (port: string) => {
      const candidates = incoming.filter((w) => w.targetHandle === port);
      if (candidates.length > 1) {
        return undefined;
      }
      const w = candidates[0];
      return w ? read(w.source, w.sourceHandle, path) : null;
    };
    let value: Output | null | undefined;
    if (card.kind === "chat") {
      const block = agentChatBlocks(ctx, id).find((b) => b.handle === handle);
      if (block) {
        value = { kind: "text", text: block.text };
      }
    } else if (card.kind === "select") {
      value =
        selectedAgentOutputs(ctx, id).find((p) => p.handle === handle)?.file ??
        undefined;
    } else if (card.outputs.some((o) => o.handle === handle)) {
      if (card.kind === "textEditor") {
        const history = ctx.tx.readHistory("text", id);
        const note = noteText(history, id);
        if ("markdown" in note) {
          const markdown =
            history.kind === "absent" && typeof data?.get("value") === "string"
              ? data.get("value")
              : note.markdown;
          value =
            typeof markdown === "string" && markdown
              ? { kind: "text", text: markdown }
              : null;
        }
      } else if (card.kind === "llmText") {
        const h = ctx.tx.readHistory("llm", id);
        const v =
          h.kind === "present"
            ? h.record.versions.find((v) => v.id === h.record.selectedVersionId)
            : null;
        if (typeof v?.text === "string") {
          value = { kind: "text", text: v.text };
        }
      } else if (card.kind === "coalesce") {
        const primary = upstream("coalesce-primary");
        value = primary === null ? upstream("coalesce-fallback") : primary;
      } else if (card.kind === "viewer") {
        value = upstream("viewer-data");
      } else if (card.kind === "merge") {
        const mode = data?.get("separator"),
          custom = data?.get("customSeparator");
        const sep =
          mode === "custom" && typeof custom === "string"
            ? custom
            : mode === "space"
              ? " "
              : mode === "newline"
                ? "\n"
                : mode === "comma"
                  ? ", "
                  : "\n\n";
        const parts = incoming
          .filter((w) => w.targetHandle === "merge-in")
          .map((w) => read(w.source, w.sourceHandle, path));
        if (parts.some((part) => part === undefined)) {
          return undefined;
        }
        const merged = parts
          .flatMap((p) =>
            p?.kind === "text" && p.text.trim() ? [p.text.trim()] : []
          )
          .join(sep);
        value = merged ? { kind: "text", text: merged } : null;
      } else if (card.kind === "segmentImage") {
        value = agentNodeMedia(
          ctx,
          id,
          undefined,
          handle === "segment-image-cutout" ? "cutout" : undefined
        );
      } else if (
        card.kind === "media" ||
        (card.kind === "object3d" && handle === "object3d-model-out") ||
        [
          "llmImage",
          "llmVideo",
          "llmAudio",
          "imageUpscale",
          "captureFrame",
          "videoUpscale",
          "replace",
          "model3d",
        ].includes(card.kind)
      ) {
        const file = agentNodeMedia(ctx, id),
          type = card.outputs.find((o) => o.handle === handle)?.datatype;
        if (
          file &&
          (file.kind === type || (file.kind === "model" && type === "model3d"))
        ) {
          value = file;
        } else if (
          card.kind === "media" &&
          (!(data?.get("media") || data?.get("image")) ||
            (file && file.kind !== type))
        ) {
          value = null;
        } else if (
          card.kind === "replace" &&
          !data?.get("media") &&
          !data?.get("image") &&
          ctx.tx.readHistory("llm", id).kind === "absent"
        ) {
          value = null;
        }
      }
    }
    known.set(key, value);
    return value;
  }
  return (id: string, handle: string | null) => read(id, handle) ?? null;
}
