import {
  MOTION_SPRING,
  useMotionReduced,
  type ViewerNodeSize,
} from "@splayflo/uikit";
import { useReactFlow } from "@xyflow/react";
import { type AnimationPlaybackControls, animate } from "motion/react";
import * as React from "react";
import { useCanvasDoc } from "@/canvasDoc/useCanvasDoc";
import { nodeSize } from "@/utils/nodeSize/nodeSize";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { useUpdateNodeData } from "@/utils/useUpdateNodeData/useUpdateNodeData";
import { viewerMediaFitPatch } from "./viewerMediaFitPatch";

type Move = { target: ViewerNodeSize; controls: AnimationPlaybackControls[] };

/**
 * Fits a viewer card to its media (`viewerMediaFitPatch`) by moving it there
 * on the `resize` spring (`MOTION_SPRING.resize`) instead of setting the size in one frame.
 *
 * The node's own `width`/`height` move, not the card's paint, so wires, a
 * frame hugging the card and the selection box all follow it. It is a system
 * write: nothing here opens an undo step.
 *
 * - Asking mid-move for the size the card is heading to leaves the move
 *   running; any other size takes the card on from wherever it has reached.
 * - A hand resize stops the move: at once when React Flow flags the gesture
 *   (`resizing`), and through `stopFittingCard` when it ends.
 * - Under reduce motion (`MotionProvider`) the card takes its size in one
 *   step: `animate(...)` on a value is outside `MotionConfig`.
 */
export function useViewerCardFit(id: string): {
  fitCardToMedia: (wanted: ViewerNodeSize) => void;
  stopFittingCard: () => void;
} {
  const { getNode, updateNode } = useReactFlow();
  const updateData = useUpdateNodeData(id, mergeNodeDataPatch);
  const canvasDoc = useCanvasDoc();
  const move = React.useRef<Move | null>(null);
  const reduced = useMotionReduced();

  const stopMove = React.useCallback(() => {
    for (const controls of move.current?.controls ?? []) {
      controls.stop();
    }
    if (move.current !== null) {
      canvasDoc.reportCardFit(id, false);
    }
    move.current = null;
  }, [canvasDoc, id]);

  React.useEffect(() => stopMove, [stopMove]);

  const fitCardToMedia = React.useCallback(
    (wanted: ViewerNodeSize) => {
      const node = getNode(id);
      if (!node) {
        return;
      }
      const patch = viewerMediaFitPatch(node, wanted);
      const heading = move.current?.target;
      if (
        !patch ||
        (heading?.width === patch.width && heading.height === patch.height)
      ) {
        return;
      }
      stopMove();

      const from = nodeSize(node);
      const target = patch;
      if (reduced) {
        updateNode(id, target);
        return;
      }

      const thisMove: Move = { target, controls: [] };
      move.current = thisMove;
      canvasDoc.reportCardFit(id, true);
      let running = 0;
      const settle = () => {
        running = Math.max(0, running - 1);
        if (running === 0 && move.current === thisMove) {
          canvasDoc.reportCardFit(id, false);
          move.current = null;
        }
      };
      const run = (
        start: number,
        end: number,
        write: (value: number) => void
      ) => {
        if (start === end) {
          return;
        }
        running += 1;
        thisMove.controls.push(
          animate(start, end, {
            ...MOTION_SPRING.resize,
            onUpdate: (value) => {
              if (getNode(id)?.resizing) {
                stopMove();
                return;
              }
              write(value);
            },
            onComplete: settle,
          })
        );
      };
      run(from.width, target.width, (width) => updateNode(id, { width }));
      run(from.height, target.height, (height) => updateNode(id, { height }));
      if (running === 0) {
        // Nothing to animate (the card already has this size): rest at once.
        settle();
      }
    },
    [canvasDoc, getNode, id, reduced, stopMove, updateNode]
  );

  const stopFittingCard = React.useCallback(() => {
    stopMove();
    updateData({ cardFit: "manual" });
  }, [stopMove, updateData]);

  return { fitCardToMedia, stopFittingCard };
}
