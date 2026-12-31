import { type Edge, type Node, useStoreApi } from "@xyflow/react";
import * as React from "react";
import * as Y from "yjs";
import { useOptionalCanvasLease } from "@/storage/CanvasLeaseContext";
import { buildCanvasDoc } from "./buildCanvasDoc";
import { useCanvasDocHandle } from "./CanvasDocHandleContext";
import { createCanvasDocBridge } from "./createCanvasDocBridge";
import type { FieldClassifier } from "./types";
import { useRemoteGraphMotion } from "./useRemoteGraphMotion";

/**
 * Attaches the canvas document and the bridge (spec §2, "Attaching"). It
 * wraps `<ReactFlow>`, so its layout effect runs after React Flow filled its
 * store from `defaultNodes`, and its cleanup runs before React Flow's
 * `StoreUpdater` empties it: the bridge never sees the empty store. Outside
 * an editor (no handle) it renders its children only.
 *
 * A lease that carries a document (the synced kind, sync spec §9, "Attaching
 * a stored document") has it attached as it is: nothing is built, the store
 * is the bridge's previous state, each prompt is registered with the string
 * the store holds (derived at load), and the bridge catches the store up to
 * the updates the document took since `load` (`lease.document.loaded`). The
 * session owns that document, so a detach leaves it alive and a remount
 * attaches it again. Without one (the local kind, node tests, Storybook) the
 * provider builds a document from the store, as in 3.2, and destroys it at
 * detach.
 *
 * The bridge's mode comes from the lease's status, read once at attach (sync
 * spec §9, "A reader writes nothing"; row 25): owner for an owner lease,
 * reader for any other. The editor renders `<ReactFlow>` only after the
 * lease left `opening`, and a reader that becomes owner reloads, so a bridge
 * never changes mode. With no lease (node tests, Storybook) it is owner, as
 * before.
 */
export function CanvasDocProvider({
  classifier,
  children,
  liveRemoteMotionReady = true,
  retiredNodeKinds,
}: {
  classifier: FieldClassifier;
  children: React.ReactNode;
  liveRemoteMotionReady?: boolean;
  retiredNodeKinds?: ReadonlySet<string>;
}) {
  const handle = useCanvasDocHandle();
  const store = useStoreApi<Node, Edge>();
  const lease = useOptionalCanvasLease();
  const onRemotePresence = useRemoteGraphMotion(liveRemoteMotionReady);
  React.useLayoutEffect(() => {
    if (handle === null) {
      return;
    }
    const mode =
      lease === null || lease.status.get() === "owner" ? "owner" : "reader";
    const stored = lease?.document ?? null;
    const doc = stored === null ? new Y.Doc() : stored.doc;
    const lists = () => ({
      nodes: store.getState().nodes,
      edges: store.getState().edges,
    });
    if (stored === null) {
      buildCanvasDoc(doc, lists(), classifier);
    }
    const bridge = createCanvasDocBridge({
      doc,
      store: {
        getState: lists,
        subscribe: (listener) =>
          store.subscribe((state, previous) =>
            listener(
              { nodes: state.nodes, edges: state.edges },
              { nodes: previous.nodes, edges: previous.edges }
            )
          ),
      },
      setNodes: handle.setNodes,
      setEdges: handle.setEdges,
      classifier,
      retiredNodeKinds,
      onRemotePresence,
      motion: handle,
      requestFrame: handle.requestFrame,
      steps: handle.steps,
      mode,
      loaded: stored?.loaded,
      onQuietWrite: handle.quietWritten,
      onForeignPromptWrite: (nodeId, key) => {
        // Vite replaces `import.meta.env.DEV` with a boolean literal.
        if (import.meta.env.DEV) {
          console.error(
            `Canvas document: ${key} of ${nodeId} was written in the store, not in its fragment; the fragment is unchanged`
          );
        }
      },
    });
    const unsubscribe = store.subscribe((state, previous) =>
      bridge.onStoreChange(
        { nodes: state.nodes, edges: state.edges },
        { nodes: previous.nodes, edges: previous.edges }
      )
    );
    const stopPointers = handle.trackPointers(window);
    handle.attach(doc, bridge);
    return () => {
      handle.detach();
      unsubscribe();
      stopPointers();
      bridge.detach();
      if (stored === null) {
        doc.destroy();
      }
    };
  }, [classifier, handle, lease, onRemotePresence, retiredNodeKinds, store]);
  return <>{children}</>;
}
