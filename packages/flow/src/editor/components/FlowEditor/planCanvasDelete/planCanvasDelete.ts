import type { Edge, Node } from "@xyflow/react";
import { hasMediaLedgerEntries } from "@/nodes/llm/hasMediaLedgerEntries";
import type { NodeTakedown } from "@/registry/types";

export const VIDEO_LEDGER_DELETE_REFUSAL =
  "Stop or dismiss unresolved image or video jobs before deleting this node";

type DeleteAsk = { question: string; nodes: Node[] };

/**
 * Decides whether a delete may go ahead, and names it. React Flow hands the
 * whole removal set to `onBeforeDelete` before it removes anything, so a
 * refusal here removes nothing — not even the edges, which it used to.
 *
 * `ask` names the nodes whose kind's takedown is up and whose id `confirmed`
 * lacks, with the first one's question: the delete asks before it goes
 * ahead. A job ledger's refusal still comes first.
 */
export function planCanvasDelete(input: {
  nodes: readonly Node[];
  edges: readonly Edge[];
  takedownOf?: (node: Node) => NodeTakedown | undefined;
  confirmed?: ReadonlySet<string>;
}): { refusal: string | null; label: string; ask: DeleteAsk | null } {
  if (input.nodes.some((node) => hasMediaLedgerEntries(node.data))) {
    return { refusal: VIDEO_LEDGER_DELETE_REFUSAL, label: "Delete", ask: null };
  }
  return { refusal: null, label: deleteLabel(input), ask: askFor(input) };
}

function deleteLabel(input: {
  nodes: readonly Node[];
  edges: readonly Edge[];
}): string {
  const nodeCount = input.nodes.length;
  const edgeCount = input.edges.length;
  if (nodeCount > 0) {
    return nodeCount === 1 ? "Delete node" : `Delete ${nodeCount} nodes`;
  }
  return edgeCount === 1 ? "Delete wire" : `Delete ${edgeCount} wires`;
}

function askFor(input: {
  nodes: readonly Node[];
  takedownOf?: (node: Node) => NodeTakedown | undefined;
  confirmed?: ReadonlySet<string>;
}): DeleteAsk | null {
  let question: string | null = null;
  const nodes: Node[] = [];
  for (const node of input.nodes) {
    if (input.confirmed?.has(node.id)) {
      continue;
    }
    const takedown = input.takedownOf?.(node);
    if (takedown?.isUp(node.data)) {
      question ??= takedown.question;
      nodes.push(node);
    }
  }
  return question === null ? null : { question, nodes };
}
