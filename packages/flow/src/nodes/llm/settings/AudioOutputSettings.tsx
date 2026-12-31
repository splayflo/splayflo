import type { RoutingOperation } from "@splayflo/models/contracts/types";
import { Label, Node, Switch } from "@splayflo/uikit";
import { useId } from "react";
import type { LlmAudioSettings } from "@/nodes/llm/types";
import { contractDurationRange } from "./contractDurationRange";
import { DurationField } from "./DurationField";

export function AudioOutputSettings({
  operation,
  settings,
  disabled,
  onChange,
}: {
  operation?: RoutingOperation;
  settings: LlmAudioSettings;
  disabled: boolean;
  onChange: (patch: Partial<LlmAudioSettings>) => void;
}) {
  const loopId = useId();
  const duration = operation?.settings.duration;
  const range = duration && contractDurationRange(duration);
  const loop = operation?.settings.loop;
  const loopDefault =
    loop?.type === "boolean" && loop.default.kind === "value"
      ? loop.default.value === true
      : undefined;
  if (range === undefined && loopDefault === undefined) {
    return null;
  }
  return (
    <Node.Section
      aria-label="Sound output settings"
      className="nodrag nopan flex flex-col gap-3"
      data-slot="llm-sound-output-settings"
    >
      {range ? (
        <DurationField
          disabled={disabled}
          durationsSeconds={[]}
          onChange={(value) => onChange({ duration: value })}
          range={range}
          value={settings.duration}
        />
      ) : null}
      {loopDefault !== undefined ? (
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor={loopId}>Seamless loop</Label>
          <Switch
            checked={settings.loop ?? loopDefault}
            disabled={disabled}
            id={loopId}
            onCheckedChange={(value) => onChange({ loop: value })}
          />
        </div>
      ) : null}
    </Node.Section>
  );
}
