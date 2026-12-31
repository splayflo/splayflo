import {
  freeSpotBesideBoxes,
  promptRevisionKey,
  readChatCard,
} from "@splayflo/flow/headless";
import { sharedCanvasRevision } from "@splayflo/sync";
import { isRecord } from "@/types/typeguards";
import { chatHistoryBlocks } from "../agentOutput";
import type { AgentToolDeps } from "../createAgentToolContext";
import type { AgentCanvasRead } from "../types";
import { agentCard } from "./agentCatalog";
import { createAgentGraphNode } from "./createAgentGraphNode";
import { dataOf, nodesOf, readPosition } from "./graphState";

export function placeAgentPrompt(
  ctx: AgentCanvasRead,
  edits: AgentToolDeps["edits"],
  node: string,
  revision: string,
  handle: string,
  action: "place" | "update",
  noteRevision?: string
) {
  const nodes = nodesOf(ctx.graph.doc),
    chat = nodes.get(node),
    fields = chat && dataOf(chat);
  const history = ctx.tx.readHistory("chat", node),
    note = agentCard("textEditor");
  const unavailable = { kind: "refused", code: "unavailable" };
  const conflict = { kind: "refused", code: "conflict" };
  if (
    !chat ||
    chat.get("type") !== "chat" ||
    !fields ||
    !note ||
    history.kind !== "present"
  ) {
    return unavailable;
  }
  if (sharedCanvasRevision(history.record) !== revision) {
    return conflict;
  }
  const block = chatHistoryBlocks(history.record).find(
    (b) => b.handle === handle
  );
  if (!block) {
    return unavailable;
  }
  const links = readChatCard(fields.toJSON()).promptLinks;
  const link = links[block.id];
  const label = fields.get("name");
  const origin = {
    type: "import" as const,
    sourceNodeId: node,
    sourceHandle: "chat-prompt",
    sourceLabel:
      typeof label === "string" && label.trim()
        ? label.trim()
        : (agentCard("chat")?.title ?? node),
    sourceRevisionKey: promptRevisionKey(block.id, block.messageId),
  };
  const at = Date.now();
  if (link && nodes.get(link)?.get("type") === "textEditor") {
    if (action === "place") {
      return { kind: "linked", node: link };
    }
    const h = ctx.tx.readHistory("text", link);
    if (h.kind !== "absent" && h.kind !== "present") {
      return unavailable;
    }
    const record = h.kind === "present" ? h.record : null;
    if (sharedCanvasRevision(record) !== noteRevision) {
      return conflict;
    }
    const latest = record?.versions
      .map((v) => v.origin)
      .find(
        (o) =>
          isRecord(o) &&
          o.type === "import" &&
          o.sourceNodeId === node &&
          o.sourceHandle === origin.sourceHandle
      );
    if (
      isRecord(latest) &&
      latest.sourceRevisionKey === origin.sourceRevisionKey
    ) {
      return { kind: "current", node: link };
    }
    return ctx.tx.editNote(link, { append: block.text, origin }, at)
      ? { kind: "updated", node: link }
      : unavailable;
  }
  if (action === "update") {
    return unavailable;
  }

  const box = (id: string) => {
    const card = nodes.get(id),
      pos = readPosition(card?.get("position"));
    if (!(card && pos)) {
      return null;
    }
    const width = card.get("width"),
      height = card.get("height"),
      hint = agentCard(card.get("type"))?.sizeHint;
    return {
      ...pos,
      width: typeof width === "number" ? width : (hint?.width ?? 0),
      height: typeof height === "number" ? height : (hint?.height ?? 0),
    };
  };
  const anchor = box(node);
  if (!anchor) {
    return unavailable;
  }
  let parent = chat.get("parentId");
  const seen = new Set([node]);
  while (typeof parent === "string") {
    const frame = box(parent);
    if (seen.has(parent) || !frame) {
      return conflict;
    }
    seen.add(parent);
    anchor.x += frame.x;
    anchor.y += frame.y;
    parent = nodes.get(parent)?.get("parentId");
  }
  const boxes = [...nodes].flatMap(([id, card]) => {
    const rect = !card.get("parentId") && box(id);
    return rect ? [rect] : [];
  });
  const position = freeSpotBesideBoxes(anchor, note.sizeHint, boxes);
  return edits.trackSelection(ctx, "Put Chat prompt on canvas", () => {
    const id = crypto.randomUUID();
    createAgentGraphNode(ctx.graph.doc, id, block.label, {
      op: "create_node",
      kind: "textEditor",
      name: "note",
      position,
    });
    fields.set("promptLinks", { ...links, [block.id]: id });
    if (
      !(
        ctx.tx.writeCanvas(at, true) &&
        ctx.tx.editNote(id, { append: block.text, origin }, at)
      )
    ) {
      throw new Error("Could not save the linked Chat prompt");
    }
    return { kind: "placed", node: id };
  });
}
