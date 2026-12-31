import { useStore as useNanostore } from "@nanostores/react";
import { toast, useMotionReduced } from "@splayflo/uikit";
import { useReactFlow, useStore } from "@xyflow/react";
import * as React from "react";
import { getSourceLabel } from "@/nodes/getSourceLabel/getSourceLabel";
import {
  $flowCascadeBlock,
  clearFlowCascadeBlock,
  narrowFlowCascadeBlock,
} from "@/stores/flowCascadeBlock";
import { $flowNodeRunners } from "@/stores/flowNodeRunners";
import { $flowNodeStates } from "@/stores/flowNodeStates";
import { pickRecordKeys } from "@/utils/pickRecordKeys";
import { pruneCascadeBlock } from "@/utils/pruneCascadeBlock/pruneCascadeBlock";
import { sameWiring } from "@/utils/sameWiring/sameWiring";
import { shallowEqualRecords } from "@/utils/shallowEqualRecords";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";
import { showCascadeBlockers } from "./showCascadeBlockers";

type ShownToast = { token: string; toastId: string; message: string };

/**
 * Toast ids this notice dismissed itself. Sonner fires `onDismiss` for those
 * too, later, from an effect; only a dismissal the user made may clear a block.
 */
const dismissedByNotice = new Set<string>();
let raised = 0;

/**
 * Turns `$flowCascadeBlock` into the blocked toast, and drops blockers once
 * they stop blocking. Renders nothing. It sits inside `<ReactFlow>` and
 * subscribes only to the blockers' states and to the wiring, so neither
 * another node's state nor a wire's animation state re-renders it.
 *
 * Every raise gets a fresh toast id: sonner updates a same-id toast by
 * spreading the old one into it, pending delete included, so a toast being
 * dismissed must never be reused. The same block's text update reuses its id
 * because that toast is not being dismissed. Show calls `preventDefault`, or
 * sonner deletes the toast after the action runs.
 */
export function CascadeBlockNotice(): null {
  const reactFlow = useReactFlow();
  // Read at the press, not when the toast was raised: the toast outlives a
  // change of the reduce motion setting.
  const reduced = React.useRef(false);
  reduced.current = useMotionReduced();
  const block = useNanostore($flowCascadeBlock);
  const blockerStates = useStoreSlice(
    $flowNodeStates,
    (all) => pickRecordKeys(all, block?.nodeIds ?? []),
    shallowEqualRecords
  );
  const runners = useNanostore($flowNodeRunners);
  const edges = useStore((state) => state.edges, sameWiring);
  const shownRef = React.useRef<ShownToast | null>(null);

  React.useEffect(() => {
    const shown = shownRef.current;
    if (block === null) {
      if (shown !== null) {
        dismissedByNotice.add(shown.toastId);
        toast.dismiss(shown.toastId);
        shownRef.current = null;
      }
      return;
    }
    // Prune before raising, so a block that no longer stands (one left over
    // from another canvas, say) never reaches the toast.
    const next = pruneCascadeBlock(block, {
      edges,
      states: blockerStates,
      runnerIds: new Set(runners.keys()),
    });
    if (
      next.nodeIds.length !== block.nodeIds.length ||
      next.edgeIds.length !== block.edgeIds.length
    ) {
      // The store answers with the narrowed block, or none, and this runs again.
      narrowFlowCascadeBlock(block.token, next);
      return;
    }
    const { token, nodeIds } = block;
    const titles = nodeIds
      .map((nodeId) => {
        const node = reactFlow.getNode(nodeId);
        return node ? getSourceLabel(node) : nodeId;
      })
      .join(", ");
    const message = `Blocked: configure ${titles} first`;
    const sameBlock = shown !== null && shown.token === token;
    if (sameBlock && shown.message === message) {
      return;
    }
    if (shown !== null && !sameBlock) {
      dismissedByNotice.add(shown.toastId);
      toast.dismiss(shown.toastId);
    }
    raised += 1;
    const toastId = sameBlock ? shown.toastId : `${token}:${raised}`;
    toast.error(message, {
      id: toastId,
      duration: Number.POSITIVE_INFINITY,
      closeButton: true,
      action: {
        label: "Show",
        onClick: (event) => {
          event.preventDefault();
          showCascadeBlockers(reactFlow, nodeIds, reduced.current);
        },
      },
      onDismiss: () => {
        if (dismissedByNotice.delete(toastId)) {
          return;
        }
        clearFlowCascadeBlock(token);
      },
    });
    shownRef.current = { token, toastId, message };
  }, [block, blockerStates, edges, reactFlow, runners]);

  React.useEffect(
    () => () => {
      const shown = shownRef.current;
      if (shown !== null) {
        dismissedByNotice.add(shown.toastId);
        toast.dismiss(shown.toastId);
        shownRef.current = null;
      }
    },
    []
  );

  return null;
}
