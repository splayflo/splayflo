import {
  CANVAS_NODES,
  type NodeIncarnation,
  readNodeIncarnation,
} from "@splayflo/sync";
import { useMotionReduced } from "@splayflo/uikit";
import { useReactFlow } from "@xyflow/react";
import { useLayoutEffect } from "react";
import type { Doc } from "yjs";
import { useCanvasDoc } from "@/canvasDoc/useCanvasDoc";
import { useFlowRegistry } from "@/registry/FlowRegistryContext";
import { showCascadeBlockers } from "./CascadeBlockNotice/showCascadeBlockers";

type CanvasCard = { nodeId: string; incarnation: NodeIncarnation };

export type FlowEditorControls = {
  /** Observes the exact live document used by the editor and its sync lease. */
  watchDocument: (listener: (doc: Doc | null) => void) => () => void;
  /** Current selected cards, identified against the live canvas document. */
  readSelection: () => CanvasCard[] | null;
  cardName: (nodeId: string) => string | null;
  /** Fits the surviving exact cards without changing focus or selection. */
  show: (cards: readonly CanvasCard[]) => boolean;
};

export function useFlowEditorControls(
  onControls: ((controls: FlowEditorControls | null) => void) | undefined
): void {
  const { getNode, getNodes, getZoom, fitView } = useReactFlow();
  const { $doc } = useCanvasDoc();
  const registry = useFlowRegistry();
  const reduced = useMotionReduced();
  useLayoutEffect(() => {
    if (onControls === undefined) {
      return;
    }
    onControls({
      watchDocument: (listener) => $doc.subscribe(listener),
      readSelection() {
        const nodes = $doc.get()?.getMap(CANVAS_NODES);
        if (nodes === undefined) {
          return null;
        }
        const selected: CanvasCard[] = [];
        for (const node of getNodes()) {
          if (node.selected) {
            const incarnation = readNodeIncarnation(nodes.get(node.id));
            if (incarnation === null) {
              return null;
            }
            selected.push({ nodeId: node.id, incarnation });
          }
        }
        return selected;
      },
      cardName(nodeId) {
        const node = getNode(nodeId);
        if (node === undefined) {
          return null;
        }
        return typeof node.data.name === "string" &&
          node.data.name.trim() !== ""
          ? node.data.name
          : (registry.definitions.get(node.type ?? "")?.title ?? null);
      },
      show(cards) {
        const nodes = $doc.get()?.getMap(CANVAS_NODES);
        const targets = cards.flatMap(({ nodeId, incarnation }) => {
          const current = readNodeIncarnation(nodes?.get(nodeId));
          return current?.client === incarnation.client &&
            current.clock === incarnation.clock
            ? [nodeId]
            : [];
        });
        if (targets.length === 0) {
          return false;
        }
        showCascadeBlockers({ fitView, getZoom }, targets, reduced);
        return true;
      },
    });
    return () => onControls(null);
  }, [
    $doc,
    fitView,
    getNode,
    getNodes,
    getZoom,
    onControls,
    reduced,
    registry,
  ]);
}
