import type { Edge } from "@xyflow/react";

/**
 * A change that only permutes wires of one target socket among the slots
 * they already hold (`moveFaninEdge`): those wires take the ranks of the
 * slots they now occupy, and no other wire's rank changes (spec §2, "Order").
 * Null for any other change.
 */
export function planSocketReorderRanks(
  before: readonly Edge[],
  after: readonly Edge[],
  rankOf: (id: string) => string | undefined
): Map<string, string> | null {
  if (before.length !== after.length) {
    return null;
  }
  const beforeIds = new Set(before.map((edge) => edge.id));
  if (!after.every((edge) => beforeIds.has(edge.id))) {
    return null;
  }
  let socket: string | null = null;
  const writes = new Map<string, string>();
  for (let slot = 0; slot < after.length; slot += 1) {
    const was = before[slot];
    const now = after[slot];
    if (was === undefined || now === undefined) {
      return null;
    }
    if (was.id === now.id) {
      continue;
    }
    const nowSocket = `${now.target}\u0000${now.targetHandle ?? ""}`;
    const wasSocket = `${was.target}\u0000${was.targetHandle ?? ""}`;
    if (nowSocket !== wasSocket || (socket !== null && socket !== nowSocket)) {
      return null;
    }
    socket = nowSocket;
    const rank = rankOf(was.id);
    if (rank === undefined) {
      return null;
    }
    writes.set(now.id, rank);
  }
  return socket === null ? null : writes;
}
