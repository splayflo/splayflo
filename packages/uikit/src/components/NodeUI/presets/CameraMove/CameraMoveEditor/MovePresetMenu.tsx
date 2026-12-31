import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/DropdownMenu";
import { NodeAction } from "@/components/NodeUI/Node/NodeAction";
import { ChevronDown } from "@/icons";
import type { MoveKeyframe, MovePreset } from "../CameraMove.types";
import { MOVE_PRESETS } from "../constants";
import { presetKeyframes } from "../utils/presetKeyframes";

type MovePresetMenuProps = {
  /** The shot's length, so a preset's seconds land where they say. */
  length: number;
  onApply: (keyframes: MoveKeyframe[], preset: MovePreset) => void;
  disabled?: boolean;
};

/** A header action that replaces every keyframe with one of the guide's moves. */
export function MovePresetMenu({
  length,
  onApply,
  disabled,
}: MovePresetMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <NodeAction shape="text">
          Preset
          <ChevronDown aria-hidden />
        </NodeAction>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Replaces every keyframe</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {MOVE_PRESETS.map((preset) => (
          <DropdownMenuItem
            key={preset.id}
            onSelect={() => onApply(presetKeyframes(preset, length), preset)}
          >
            {preset.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
