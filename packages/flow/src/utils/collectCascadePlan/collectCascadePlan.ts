import type { NodeState } from "@splayflo/uikit";
import { isVersionedOutputKind } from "@/utils/isVersionedOutputKind";
import { sourceBlocksCascade } from "@/utils/sourceBlocksCascade/sourceBlocksCascade";

export type CascadeNode = { id: string; kind: string };

export type CascadeEdge = {
  id: string;
  source: string;
  target: string;
  targetHandle: string | null;
};

export type CascadePlanInput = {
  targetNodeId: string;
  // Preserved as part of the shared cascade input shape; node kinds drive
  // required-handle lookup and edge/state metadata drives classification.
  nodes: readonly CascadeNode[];
  edges: readonly CascadeEdge[];
  includedEdgeIds?: ReadonlySet<string>;
  states: Readonly<Record<string, NodeState>>;
  runStamps: Readonly<Record<string, number>>;
  runnerIds: ReadonlySet<string>;
  requiredInputHandles: Readonly<Record<string, readonly string[]>>;
};

export type CascadePlan =
  | { status: "ready"; order: readonly string[] }
  | {
      status: "blocked";
      blockerIds: readonly string[];
      blockedEdgeIds: readonly string[];
    }
  | { status: "busy"; runningIds: readonly string[] }
  | { status: "cycle"; nodeIds: readonly string[] };

export function collectCascadePlan(input: CascadePlanInput): CascadePlan {
  const {
    targetNodeId,
    nodes,
    edges: allEdges,
    states,
    runStamps,
    runnerIds,
    requiredInputHandles,
  } = input;

  const edges = input.includedEdgeIds
    ? allEdges.filter((edge) => input.includedEdgeIds?.has(edge.id))
    : allEdges;

  // Build parent map: nodeId → [{source, handle, edgeId}]
  const parentEdges = new Map<
    string,
    Array<{ source: string; handle: string | null; edgeId: string }>
  >();
  for (const edge of edges) {
    const list = parentEdges.get(edge.target) ?? [];
    list.push({
      source: edge.source,
      handle: edge.targetHandle,
      edgeId: edge.id,
    });
    parentEdges.set(edge.target, list);
  }

  // Build required handle sets per node
  const nodeKinds = new Map<string, string>();
  for (const node of nodes) {
    nodeKinds.set(node.id, node.kind);
  }

  // Build required handle sets per node kind
  const requiredHandles = new Map<string, ReadonlySet<string>>();
  for (const [nodeKind, handles] of Object.entries(requiredInputHandles)) {
    requiredHandles.set(nodeKind, new Set(handles));
  }

  // Freshness memoization
  const freshnessCache = new Map<string, boolean>();

  function isFresh(nodeId: string, computing: ReadonlySet<string>): boolean {
    const cached = freshnessCache.get(nodeId);
    if (cached !== undefined) {
      return cached;
    }
    if (computing.has(nodeId)) {
      // Not cycle detection — this is load-bearing behaviour. A node in its
      // own ancestry never reports fresh, so every member of a feedback loop
      // is permanently stale and re-runs on each click instead of being
      // pruned. Removing this silently breaks iterative loops.
      return false;
    }

    const state: NodeState = states[nodeId] ?? "idle";
    // `ready` means there is nothing of this node to send, stamp or not: a
    // stamp outlives an output whose version was deleted after the run.
    if (state === "dirty" || state === "ready") {
      freshnessCache.set(nodeId, false);
      return false;
    }

    // Only running a versioned node itself replaces its output. Keep the
    // clicked node in the cascade so a loop runs again on each click.
    if (
      state === "complete" &&
      nodeId !== targetNodeId &&
      isVersionedOutputKind(nodeKinds.get(nodeId))
    ) {
      freshnessCache.set(nodeId, true);
      return true;
    }

    const stamp = runStamps[nodeId];
    if (stamp === undefined) {
      // Hydrated cursor / live published value: usable output without a
      // session stamp. Ready-never-ran stays stale so it still runs.
      const fresh = state === "complete";
      freshnessCache.set(nodeId, fresh);
      return fresh;
    }

    const nextComputing = new Set(computing);
    nextComputing.add(nodeId);

    const parents = parentEdges.get(nodeId) ?? [];
    for (const { source: parentId } of parents) {
      if (!runnerIds.has(parentId)) {
        continue; // non-runnable parents don't affect freshness
      }

      const pStamp = runStamps[parentId];
      if (pStamp === undefined) {
        const pState = states[parentId];
        if (pState === "idle" || pState === "complete") {
          // Idle contributes nothing; complete already has usable output.
          continue;
        }
        // Non-idle parent with no stamp → N is not fresh
        freshnessCache.set(nodeId, false);
        return false;
      }

      if (pStamp > stamp) {
        // Parent ran after this node → stale
        freshnessCache.set(nodeId, false);
        return false;
      }

      if (!isFresh(parentId, nextComputing)) {
        freshnessCache.set(nodeId, false);
        return false;
      }
    }

    freshnessCache.set(nodeId, true);
    return true;
  }

  // DFS state
  const order: string[] = [];
  const visited = new Set<string>(); // fully processed
  const inStack = new Set<string>(); // currently in DFS path (for cycle detection)
  const blockers: string[] = [];
  const blockedEdgeIds: string[] = [];
  const blockedEdgeSet = new Set<string>();
  const runningIds: string[] = [];
  const blockerSet = new Set<string>();
  const runningSet = new Set<string>();
  const cycleNodeIds = new Set<string>();
  let hasCycle = false;

  // Records the blocker and the wire it was reached through: every such wire
  // carries the blocker's empty output, so the notice marks each one.
  function addBlocker(nodeId: string, edgeId: string): void {
    if (!blockedEdgeSet.has(edgeId)) {
      blockedEdgeSet.add(edgeId);
      blockedEdgeIds.push(edgeId);
    }
    if (blockerSet.has(nodeId)) {
      return;
    }

    blockerSet.add(nodeId);
    blockers.push(nodeId);
  }

  function addRunning(nodeId: string): void {
    if (runningSet.has(nodeId)) {
      return;
    }

    runningSet.add(nodeId);
    runningIds.push(nodeId);
  }

  function visit(nodeId: string): void {
    if (hasCycle) {
      return;
    }
    if (visited.has(nodeId)) {
      return;
    }
    inStack.add(nodeId);

    const state: NodeState = states[nodeId] ?? "idle";
    if (state === "running") {
      addRunning(nodeId);
    }

    const parents = parentEdges.get(nodeId) ?? [];
    const nodeRequired =
      requiredHandles.get(nodeKinds.get(nodeId) ?? "") ?? new Set<string>();

    for (const { source: parentId, handle, edgeId } of parents) {
      if (hasCycle) {
        break;
      }

      // Back-edge. Cutting it is only order-independent when the loop passes
      // through the clicked node — the walk starts there, so it is first on
      // the stack and last to be re-reached. A loop that lives strictly
      // upstream would have its cut chosen by DFS parent-visit order, which
      // follows the persisted edge array, so it is reported instead.
      if (inStack.has(parentId)) {
        if (parentId === targetNodeId) {
          continue;
        }
        cycleNodeIds.add(parentId);
        cycleNodeIds.add(nodeId);
        hasCycle = true;
        break;
      }

      if (runnerIds.has(parentId)) {
        // Runnable parent
        if (isFresh(parentId, new Set())) {
          continue; // prune: fresh parent and its ancestors not needed
        }

        const pState: NodeState = states[parentId] ?? "idle";

        if (sourceBlocksCascade(pState, true)) {
          // Cannot run — check if required
          if (handle !== null && nodeRequired.has(handle)) {
            addBlocker(parentId, edgeId);
          }
          continue;
        }

        // Can run (ready, running, complete, error, dirty). Running parents
        // still need traversal so upstream cycles beat a busy result.
        visit(parentId);
      } else {
        // Non-runnable parent (e.g. picker)
        const pState: NodeState = states[parentId] ?? "idle";
        if (sourceBlocksCascade(pState, false)) {
          if (handle !== null && nodeRequired.has(handle)) {
            addBlocker(parentId, edgeId);
          }
        }
      }
    }

    inStack.delete(nodeId);
    visited.add(nodeId);

    if (nodeId !== targetNodeId) {
      order.push(nodeId);
    }
  }

  visit(targetNodeId);

  if (hasCycle) {
    return { status: "cycle", nodeIds: [...cycleNodeIds] };
  }
  if (runningIds.length > 0) {
    return { status: "busy", runningIds };
  }
  if (blockers.length > 0) {
    return { status: "blocked", blockerIds: blockers, blockedEdgeIds };
  }
  return { status: "ready", order };
}
