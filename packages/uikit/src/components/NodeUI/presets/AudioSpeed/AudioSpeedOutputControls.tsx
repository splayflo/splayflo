import {
  FRAME_RATE_OPTIONS,
  PARALLAX_FPS_OPTIONS,
  RESOLUTION_OPTIONS,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import { SegmentedControl } from "@/components/SegmentedControl";
import type { AudioSpeedOutputSettings } from "./types";

const settingRowClass =
  "grid min-w-0 grid-cols-[minmax(0,1fr)_12rem] items-center gap-3 @min-[50rem]/node-card:grid-cols-[auto_12rem]";

type AudioSpeedOutputControlProps = {
  value: AudioSpeedOutputSettings;
  onChange: (value: AudioSpeedOutputSettings) => void;
};

export function AudioSpeedOutputControls({
  value,
  onChange,
}: AudioSpeedOutputControlProps) {
  return (
    <div className="nodrag nokey nopan grid @min-[50rem]/node-card:w-fit w-full min-w-0 @min-[50rem]/node-card:grid-cols-[max-content_max-content] @min-[50rem]/node-card:gap-6 gap-2">
      <fieldset aria-label="Maximum resolution" className={settingRowClass}>
        <span aria-hidden className="text-meta text-muted-foreground">
          Maximum resolution
        </span>
        <SegmentedControl
          items={RESOLUTION_OPTIONS}
          onValueChange={(choice) => {
            const option = RESOLUTION_OPTIONS.find(
              ({ value: resolution }) => resolution === choice
            );
            if (option) {
              onChange({ ...value, resolution: option.value });
            }
          }}
          value={value.resolution}
        />
      </fieldset>
      <fieldset aria-label="Frame rate" className={settingRowClass}>
        <span aria-hidden className="text-meta text-muted-foreground">
          Frame rate (fps)
        </span>
        <SegmentedControl
          items={FRAME_RATE_OPTIONS}
          onValueChange={(choice) => {
            const fps = PARALLAX_FPS_OPTIONS.find(
              (rate) => String(rate) === choice
            );
            if (fps) {
              onChange({ ...value, fps });
            }
          }}
          value={String(value.fps)}
        />
      </fieldset>
    </div>
  );
}
