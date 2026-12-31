import { readComposeLayer } from "@splayflo/flow/headless";
import { hasLedgerEntries } from "@splayflo/sync";
import * as Y from "@splayflo/sync/document";
import { hasGenerationGuard, LLM_DATA_HANDLE } from "@splayflo/wire";
import { isRecord } from "@/types/typeguards";
import type { AgentCanvasRead } from "../types";
import { agentCard } from "./agentCatalog";
import { createAgentGraphNode } from "./createAgentGraphNode";
import { editAgentWireLayout, type WirePoint } from "./editAgentWireLayout";
import {
  dataOf,
  nodesOf,
  ordered,
  readAgentWires,
  readPosition,
  wiresOf,
} from "./graphState";

export type SelectionAction =
  | "delete"
  | "group"
  | "ungroup"
  | "order_inputs"
  | "compose_layer"
  | "wire_role"
  | "cut_wires"
  | "tie_wires"
  | "move_tie"
  | "untie";
export const wireRoles = [
  "automatic",
  "excluded",
  "sourceImage",
  "references",
  "firstFrame",
  "lastFrame",
  "sourceVideo",
  "referenceVideos",
  "messageImages",
  "prompt",
  "context",
  "keyframes",
  "cameraPath",
];
const refused = (code: string) => ({ kind: "refused", code });
export function editAgentSelection(
  ctx: AgentCanvasRead,
  action: SelectionAction,
  ids: readonly string[],
  role: string | undefined,
  busy: (node: string) => boolean,
  point?: WirePoint,
  layer?: unknown
) {
  const doc = ctx.graph.doc,
    nodes = nodesOf(doc),
    wires = wiresOf(doc);
  const chosen = new Set(ids);
  if (chosen.size !== ids.length || !ids.length) {
    return refused("invalid_selection");
  }
  if (
    action === "cut_wires" ||
    action === "tie_wires" ||
    action === "move_tie" ||
    action === "untie"
  ) {
    return editAgentWireLayout(doc, action, ids, point);
  }
  const edges = readAgentWires(doc);
  if (action === "compose_layer") {
    const settings = readComposeLayer(layer),
      maps = edges
        .filter(
          (e) =>
            chosen.has(e.id) &&
            e.targetHandle === "compose-in" &&
            nodes.get(e.target)?.get("type") === "compose"
        )
        .map((e) => wires.get(e.id)?.get("data"));
    if (
      !settings ||
      maps.length !== ids.length ||
      maps.some((m) => !(m instanceof Y.Map))
    ) {
      return refused("invalid_layer");
    }
    for (const m of maps) {
      if (m instanceof Y.Map) {
        m.set("composeLayer", settings);
      }
    }
  } else if (action === "order_inputs") {
    const first = edges.find((e) => e.id === ids[0]);
    if (!first) {
      return refused("invalid_selection");
    }
    const landing = edges.filter(
      (e) => e.target === first.target && e.targetHandle === first.targetHandle
    );
    if (
      landing.length !== ids.length ||
      landing.some((e) => !chosen.has(e.id))
    ) {
      return refused("invalid_selection");
    }
    // Reuse existing rank slots so edges for other sockets keep their places.
    const ranks = landing.map((e) => wires.get(e.id)?.get("rank"));
    if (
      ranks.some((rank) => typeof rank !== "string") ||
      new Set(ranks).size !== ids.length
    ) {
      return refused("ambiguous_ranks");
    }
    for (const [index, id] of ids.entries()) {
      wires.get(id)?.set("rank", ranks[index]);
    }
  } else if (action === "wire_role") {
    if (!(role && wireRoles.includes(role))) {
      return refused("invalid_role");
    }
    const selected = edges.filter((e) => chosen.has(e.id));
    if (
      selected.length !== ids.length ||
      selected.some(
        (e) =>
          e.targetHandle !== LLM_DATA_HANDLE ||
          !(wires.get(e.id)?.get("data") instanceof Y.Map)
      )
    ) {
      return refused("invalid_selection");
    }
    for (const e of selected) {
      const fields = wires.get(e.id)?.get("data");
      if (fields instanceof Y.Map) {
        fields.set("llmInputIntent", {
          version: 1,
          intent:
            role === "automatic" || role === "excluded"
              ? { kind: role }
              : { kind: "explicit", role },
        });
      }
    }
  } else {
    const selected = ordered(nodes).filter(([id]) => chosen.has(id));
    if (selected.length !== ids.length) {
      return refused("invalid_selection");
    }
    if (action === "group") {
      if (
        selected.length < 2 ||
        selected.some(([, n]) => n.get("parentId") || n.get("type") === "group")
      ) {
        return refused("invalid_selection");
      }
      const boxes = selected.map(([, n]) => {
        const pos = readPosition(n.get("position")),
          card = agentCard(n.get("type"));
        const width =
            n.get("width") ?? card?.width ?? card?.sizeHint.width ?? 0,
          height =
            n.get("height") ?? card?.height ?? card?.sizeHint.height ?? 0;
        return pos && typeof width === "number" && typeof height === "number"
          ? { ...pos, width, height }
          : null;
      });
      const sized = boxes.filter((b) => b !== null);
      if (sized.length !== ids.length) {
        return refused("missing_geometry");
      }
      const x = Math.min(...sized.map((b) => b.x)) - 40,
        y = Math.min(...sized.map((b) => b.y)) - 68;
      const id = crypto.randomUUID();
      const frame = createAgentGraphNode(doc, id, "Group", {
        op: "create_node",
        kind: "group",
        name: "frame",
        position: { x, y },
      });
      frame.set("width", Math.max(...sized.map((b) => b.x + b.width)) + 40 - x);
      frame.set(
        "height",
        Math.max(...sized.map((b) => b.y + b.height)) + 40 - y
      );
      for (const [, n] of selected) {
        const p = readPosition(n.get("position"));
        if (p) {
          n.set("parentId", id);
          n.set("position", { x: p.x - x, y: p.y - y });
        }
      }
      return { kind: "saved", frame: id };
    }
    if (
      action === "ungroup" &&
      selected.some(([, n]) => n.get("type") !== "group")
    ) {
      return refused("invalid_selection");
    }
    for (const [id, n] of selected) {
      const fields = dataOf(n)?.toJSON() ?? {};
      if (busy(id) || hasLedgerEntries(fields, hasGenerationGuard)) {
        return refused("node_busy");
      }
      if (
        n.get("type") === "webPage" &&
        fields.page != null &&
        (!isRecord(fields.page) || fields.page.live !== null)
      ) {
        return refused("live_page");
      }
    }
    for (const [id, n] of nodes) {
      const parent = n.get("parentId");
      if (!chosen.has(id) && typeof parent === "string" && chosen.has(parent)) {
        const p = readPosition(n.get("position")),
          f = readPosition(nodes.get(parent)?.get("position"));
        if (!(p && f)) {
          return refused("missing_geometry");
        }
        n.delete("parentId");
        n.set("position", { x: p.x + f.x, y: p.y + f.y });
      }
    }
    for (const edge of edges) {
      if (chosen.has(edge.source) || chosen.has(edge.target)) {
        wires.delete(edge.id);
      }
    }
    for (const id of ids) {
      nodes.delete(id);
    }
  }
  return { kind: "saved" };
}
