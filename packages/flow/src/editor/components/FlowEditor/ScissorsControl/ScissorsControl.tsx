import { Scissors } from "@splayflo/uikit/icons";
import { ControlButton } from "@xyflow/react";

/**
 * The scissors: while on, a drag on empty canvas or on a wire cuts the wires
 * it crosses, with a mouse, a finger or a pen (`useEdgeSlice`). Its own chip
 * at the top of the bottom-left stack, in the style of the history chip: a
 * finger needs a target of its own. On reads as the primary fill.
 */
export function ScissorsControl({
  on,
  onToggle,
}: {
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="react-flow__controls flow-tool-controls">
      <ControlButton
        aria-label="Cut wires"
        aria-pressed={on}
        onClick={onToggle}
        title={
          on ? "Cutting wires — drag across them (Esc stops)" : "Cut wires"
        }
      >
        <Scissors />
      </ControlButton>
    </div>
  );
}
