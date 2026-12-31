import { Node } from "@/components/NodeUI/Node/Node";
import { Crosshair } from "@/icons";

export function AreaPickerButton({
  number,
  picking,
  disabled,
  onPick,
}: {
  number: number;
  picking: boolean;
  disabled: boolean;
  onPick: () => void;
}) {
  return (
    <Node.Action
      aria-label={`Pick areas for replacement ${number}`}
      aria-pressed={picking}
      className="shrink-0 aria-pressed:border-primary aria-pressed:bg-glass-inset-bg aria-pressed:text-primary aria-pressed:hover:bg-glass-inset-bg aria-pressed:hover:text-primary"
      disabled={disabled}
      onClick={onPick}
      shape="text"
      title="Click areas in the image to add or remove them. Changes apply immediately. Press again or Escape to leave the tool."
    >
      <Crosshair />
      Pick areas
    </Node.Action>
  );
}
