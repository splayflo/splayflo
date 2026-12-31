import type { Edge, Node } from "@xyflow/react";
import { deepValueEqual } from "./deepValueEqual";
import type {
  CanvasPatch,
  IndexedElement,
  NodeFieldChange,
  StepChange,
} from "./types";

/**
 * The patch a label function reads, built from a step's writes (Yjs editor
 * model spec §3, "Labels"). A field written twice keeps its first `from` and
 * its last `to`, and leaves when they are equal, as coalesced steps merged
 * before.
 */
export function buildCanvasPatch(changes: readonly StepChange[]): CanvasPatch {
  const nodeFields = new Map<string, NodeFieldChange>();
  const edgeFields = new Map<string, NodeFieldChange>();
  const nodesAdded: IndexedElement<Node>[] = [];
  const nodesRemoved: IndexedElement<Node>[] = [];
  const edgesAdded: IndexedElement<Edge>[] = [];
  const edgesRemoved: IndexedElement<Edge>[] = [];
  let order: { from: readonly string[]; to: readonly string[] } | undefined;
  for (const change of changes) {
    if (change.type === "order") {
      order = { from: order?.from ?? change.from, to: change.to };
      continue;
    }
    if (change.type === "field") {
      const fields = change.kind === "node" ? nodeFields : edgeFields;
      const key = `${change.element.id}|${change.field}`;
      const earlier = fields.get(key);
      fields.set(key, {
        id: change.element.id,
        field: change.field,
        from: earlier === undefined ? change.from : earlier.from,
        to: change.to,
      });
      continue;
    }
    if (change.kind === "node") {
      const entry = { index: change.index, element: change.element };
      (change.type === "added" ? nodesAdded : nodesRemoved).push(entry);
    } else {
      const entry = { index: change.index, element: change.element };
      (change.type === "added" ? edgesAdded : edgesRemoved).push(entry);
    }
  }
  const moved = (fields: Map<string, NodeFieldChange>) =>
    [...fields.values()].filter(
      (field) => !deepValueEqual(field.from, field.to)
    );
  const edgeChanged = moved(edgeFields);
  return {
    nodes: {
      added: nodesAdded,
      removed: nodesRemoved,
      changed: moved(nodeFields),
    },
    edges: {
      added: edgesAdded,
      removed: edgesRemoved,
      ...(edgeChanged.length > 0 ? { changed: edgeChanged } : {}),
      ...(order === undefined || deepValueEqual(order.from, order.to)
        ? {}
        : { order }),
    },
  };
}
