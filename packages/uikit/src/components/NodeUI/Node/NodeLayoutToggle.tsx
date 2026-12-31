import { Columns2 } from "@/icons";
import { NodeAction } from "./NodeAction";
import type { NodeCardLayout } from "./NodeLayout";

export function NodeLayoutToggle({
  disabled,
  layout,
  onLayoutChange,
}: {
  disabled?: boolean;
  layout: NodeCardLayout;
  onLayoutChange: (layout: NodeCardLayout) => void;
}) {
  const wide = layout === "wide";
  return (
    <NodeAction
      aria-label="Wide layout"
      aria-pressed={wide}
      className="nokey aria-pressed:bg-glass-inset-bg aria-pressed:text-foreground"
      disabled={disabled}
      onClick={() => onLayoutChange(wide ? "compact" : "wide")}
      title={wide ? "Switch to compact layout" : "Switch to wide layout"}
    >
      <Columns2 aria-hidden />
    </NodeAction>
  );
}
