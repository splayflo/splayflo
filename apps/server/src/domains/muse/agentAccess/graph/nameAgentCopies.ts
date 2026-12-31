import type * as Y from "yjs";
import { agentCard } from "./agentCatalog";
import { dataOf, nodesOf } from "./graphState";
/** A blank imported card with no explicit clear would trigger the editor's paid
 * naming observer on open. Set its deterministic name in the creation write. */
export function nameAgentCopies(
  doc: Y.Doc,
  ids: Iterable<string> = nodesOf(doc).keys()
) {
  const nodes = nodesOf(doc);
  for (const id of ids) {
    const node = nodes.get(id),
      data = node && dataOf(node);
    if (!(node && data) || data.get("nameCleared") === true) {
      continue;
    }
    const name = data.get("name");
    if (typeof name === "string" && name.trim()) {
      continue;
    }
    data.set("name", agentCard(node.get("type"))?.title ?? "Card");
  }
}
