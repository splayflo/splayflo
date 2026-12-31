import type { Edge, Node } from "@xyflow/react";
import type { FlowLists } from "../types";

type Queued =
  | { kind: "node"; run: (nodes: Node[]) => Node[] }
  | { kind: "edge"; run: (edges: Edge[]) => Edge[] };

export type FakeFlowStore = {
  getState: () => FlowLists;
  subscribe: (
    listener: (state: FlowLists, previous: FlowLists) => void
  ) => () => void;
  setNodes: (updater: (nodes: Node[]) => Node[]) => void;
  setEdges: (updater: (edges: Edge[]) => Edge[]) => void;
  drain: () => void;
  write: (next: Partial<FlowLists>) => void;
  queued: () => number;
};

/**
 * React Flow's store, as the bridge sees it. `setNodes`/`setEdges` queue, as
 * `useReactFlow()`'s do; `drain` runs the node queue, then the edge queue,
 * each into one store write (React Flow's two layout effects), made whenever
 * that queue held anything. `write` is a
 * direct store write, as React Flow's own dimension and selection changes.
 */
export function createFakeFlowStore(initial: FlowLists): FakeFlowStore {
  let state = initial;
  const queue: Queued[] = [];
  const listeners = new Set<(state: FlowLists, previous: FlowLists) => void>();
  const commit = (next: FlowLists) => {
    const previous = state;
    state = next;
    for (const listener of listeners) {
      listener(state, previous);
    }
  };
  return {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setNodes: (run) => {
      queue.push({ kind: "node", run });
    },
    setEdges: (run) => {
      queue.push({ kind: "edge", run });
    },
    drain: () => {
      const items = queue.splice(0);
      // React Flow sets its store after every drain of a queue, even when
      // the updaters handed the same array back (`index.mjs:907-927`,
      // `:3259-3290`), so its listeners always hear about the drain.
      if (items.some((item) => item.kind === "node")) {
        let nodes = state.nodes;
        for (const item of items) {
          if (item.kind === "node") {
            nodes = item.run(nodes);
          }
        }
        commit({ ...state, nodes });
      }
      if (items.some((item) => item.kind === "edge")) {
        let edges = state.edges;
        for (const item of items) {
          if (item.kind === "edge") {
            edges = item.run(edges);
          }
        }
        commit({ ...state, edges });
      }
    },
    write: (next) => commit({ ...state, ...next }),
    queued: () => queue.length,
  };
}
