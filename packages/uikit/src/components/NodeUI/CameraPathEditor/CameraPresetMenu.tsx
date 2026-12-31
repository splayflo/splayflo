import type { CameraKeyframe } from "@splayflo/models";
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
import { CAMERA_PRESETS } from "./constants";
import type { CameraPreset } from "./types";
import { presetKeyframes } from "./utils/presetKeyframes";

type CameraPresetMenuProps = {
  onApply: (keyframes: CameraKeyframe[], preset: CameraPreset) => void;
  disabled?: boolean;
};

/** A header action that replaces the path with one of our preset moves. */
export function CameraPresetMenu({ onApply, disabled }: CameraPresetMenuProps) {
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
        {CAMERA_PRESETS.map((preset) => (
          <DropdownMenuItem
            key={preset.id}
            onSelect={() => onApply(presetKeyframes(preset), preset)}
          >
            {preset.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
