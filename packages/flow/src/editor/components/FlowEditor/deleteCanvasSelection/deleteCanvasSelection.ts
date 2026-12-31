import type { Edge, Node, ReactFlowInstance } from "@xyflow/react";
import { ALL_SCOPE } from "@/canvasHistory/scopePresets";
import type { CanvasHistory, CanvasPatch } from "@/canvasHistory/types";
import { planCanvasDelete } from "@/editor/components/FlowEditor/planCanvasDelete/planCanvasDelete";
import { planGroupDeleteKey } from "@/utils/planGroupDeleteKey/planGroupDeleteKey";
import { ungroupNodes } from "@/utils/ungroupFrame/ungroupFrame";

/** "Delete 3 nodes" -> "delete 3 nodes", for splicing into "Ungroup and …". */
function lowerFirst(text: string): string {
  return text.length === 0 ? text : text[0].toLowerCase() + text.slice(1);
}

/**
 * Names the step from the CLOSED patch, not from the plan computed before
 * `record` ran: the patch is what actually changed, which is the same
 * source `onBeforeDelete` uses (`planCanvasDelete`), so a plain delete
 * through this function and one through the frame's trash button read
 * identically on the Undo button. `hasUngroup` still comes from the plan,
 * because an ungroup alone changes `parentId` (`nodes.changed`), not
 * `nodes.removed` — the patch has nothing else to distinguish it by.
 */
function deleteKeyLabel(hasUngroup: boolean) {
  return (patch: CanvasPatch): string => {
    const removedNodes = patch.nodes.removed.map((item) => item.element);
    const removedEdges = patch.edges.removed.map((item) => item.element);
    if (removedNodes.length === 0 && removedEdges.length === 0) {
      return "Ungroup";
    }
    const deleteLabel = planCanvasDelete({
      nodes: removedNodes,
      edges: removedEdges,
    }).label;
    return hasUngroup ? `Ungroup and ${lowerFirst(deleteLabel)}` : deleteLabel;
  };
}

/**
 * Deletes the current selection the way the Delete key does: selected frames
 * ungroup (or delete, with Shift), selected nodes and edges delete. One
 * implementation for the key and the temporary group's Delete button.
 *
 * Returns whether anything changed, so the key handler calls `preventDefault`
 * only when the key did something.
 *
 * The whole key is one undo step: the ungroup, the deletes, and the refit
 * that follows. `onBeforeDelete` runs synchronously inside `deleteElements`
 * and joins this step rather than opening its own — a nested `record` call
 * only widens the joined step's scope, it never replaces the label — so
 * `deleteKeyLabel` above, resolved against the closed patch, is what the
 * user sees on Undo.
 */
export function deleteCanvasSelection(
  rf: Pick<
    ReactFlowInstance<Node, Edge>,
    "getNodes" | "getEdges" | "setNodes" | "deleteElements"
  >,
  shift: boolean,
  record: CanvasHistory["record"]
): boolean {
  const plan = planGroupDeleteKey(rf.getNodes(), rf.getEdges(), shift);
  if (
    plan.ungroupFrameIds.length === 0 &&
    plan.deleteNodeIds.length === 0 &&
    plan.deleteEdgeIds.length === 0
  ) {
    return false;
  }
  // `fn` hands back `deleteElements`'s promise so the step stays open until
  // the removal lands: React Flow runs `onBeforeDelete` first, so the nodes
  // are still there when the callback returns.
  record(
    deleteKeyLabel(plan.ungroupFrameIds.length > 0),
    () => {
      if (plan.ungroupFrameIds.length > 0) {
        rf.setNodes((nodes) => ungroupNodes(nodes, plan.ungroupFrameIds));
      }
      if (plan.deleteNodeIds.length === 0 && plan.deleteEdgeIds.length === 0) {
        return;
      }
      return rf.deleteElements({
        nodes: plan.deleteNodeIds.map((id) => ({ id })),
        edges: plan.deleteEdgeIds.map((id) => ({ id })),
      });
    },
    { scope: ALL_SCOPE }
  );
  return true;
}
