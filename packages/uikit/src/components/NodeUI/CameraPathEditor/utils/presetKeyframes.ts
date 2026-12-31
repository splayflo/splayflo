import type { CameraKeyframe } from "@splayflo/models";
import type { CameraPreset } from "@/components/NodeUI/CameraPathEditor/types";
import { resampleKeyframes } from "./resampleKeyframes";

/** A preset's keyframes: its control poses, resampled to its own count. */
export function presetKeyframes(preset: CameraPreset): CameraKeyframe[] {
  return resampleKeyframes(preset.controls, preset.count);
}
