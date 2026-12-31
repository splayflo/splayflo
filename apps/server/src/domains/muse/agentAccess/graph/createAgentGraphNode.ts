import * as Y from "@splayflo/sync/document";
import { agentCard, cardDefaults } from "./agentCatalog";
import { appendRank, nodesOf } from "./graphState";
import type { AgentGraphOperation } from "./types";
export function createAgentGraphNode(
  doc: Y.Doc,
  id: string,
  label: string,
  operation: Extract<AgentGraphOperation, { op: "create_node" }>,
  media?: unknown
) {
  const card = agentCard(operation.kind);
  if (!card) {
    throw new Error("Unknown Muse node kind");
  }
  const nodes = nodesOf(doc);
  const node = new Y.Map<unknown>();
  const data = new Y.Map<unknown>();
  const rank = appendRank(nodes);
  nodes.set(id, node);
  node.set("type", card.kind);
  node.set("position", { ...operation.position });
  if (rank !== null) {
    node.set("rank", rank);
  }
  if (card.width) {
    node.set("width", card.width);
  }
  if (card.height) {
    node.set("height", card.height);
  }
  node.set("data", data);
  for (const [key, value] of Object.entries(cardDefaults(card))) {
    data.set(key, structuredClone(value));
  }
  data.set("name", label);
  if (media) {
    data.set(card.kind === "object3d" ? "model" : "media", media);
  }
  for (const key of card.fragments) {
    const fragment = new Y.XmlFragment();
    data.set(key, fragment);
    fragment.insert(0, [new Y.XmlElement("paragraph")]);
  }
  return node;
}
