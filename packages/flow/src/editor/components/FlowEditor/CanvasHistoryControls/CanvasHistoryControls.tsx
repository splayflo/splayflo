import { useStore as useNanostore } from "@nanostores/react";
import { Redo2, Undo2 } from "@splayflo/uikit/icons";
import { ControlButton } from "@xyflow/react";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { useCanvasWriterStatus } from "@/editor/FlowPersistenceContext";

/**
 * Its own chip, in the style of the zoom column, directly above it: the two
 * actions are canvas-wide, not view controls, and a finger needs a target
 * that is not in the middle of the zoom buttons.
 */
export function CanvasHistoryControls() {
  const history = useCanvasHistory();
  const labels = useNanostore(history.$labels);
  const owner = useCanvasWriterStatus() === "owner";
  const undoTitle =
    labels.undoLabel === null ? "Undo" : `Undo ${labels.undoLabel}`;
  const redoTitle =
    labels.redoLabel === null ? "Redo" : `Redo ${labels.redoLabel}`;
  return (
    // `flow-history-controls` matches no CSS rule today; it's a selector
    // hook so a later rule can target this chip without also hitting the
    // zoom column, both of which carry `react-flow__controls`.
    <div className="react-flow__controls flow-history-controls">
      <ControlButton
        aria-label={undoTitle}
        disabled={!owner || labels.undoLabel === null}
        onClick={() => history.undo()}
        title={undoTitle}
      >
        <Undo2 />
      </ControlButton>
      <ControlButton
        aria-label={redoTitle}
        disabled={!owner || labels.redoLabel === null}
        onClick={() => history.redo()}
        title={redoTitle}
      >
        <Redo2 />
      </ControlButton>
    </div>
  );
}
