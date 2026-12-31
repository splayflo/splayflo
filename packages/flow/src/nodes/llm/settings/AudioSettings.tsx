import type { RoutingOperation } from "@splayflo/models/contracts/types";
import { Node, Slider } from "@splayflo/uikit";
import type { LlmAudioSettings } from "@/nodes/llm/types";
import { FIELD_LABEL_CLASS } from "./fieldLabelClass";

export function AudioSettings({
  operation,
  settings,
  disabled,
  onChange,
}: {
  operation?: RoutingOperation;
  settings: LlmAudioSettings;
  disabled: boolean;
  onChange: (next: LlmAudioSettings) => void;
}) {
  const influence = operation?.settings.promptInfluence;
  const defaultValue =
    influence?.default.kind === "value" &&
    typeof influence.default.value === "number"
      ? influence.default.value
      : undefined;
  const value = settings.promptInfluence ?? defaultValue;
  return (
    <>
      {influence?.minimum !== undefined &&
      influence.maximum !== undefined &&
      value !== undefined ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className={FIELD_LABEL_CLASS}>Prompt influence</span>
            <span className="text-foreground text-meta tabular-nums">
              {value.toFixed(2)}
            </span>
          </div>
          <Slider
            aria-label="Prompt influence"
            disabled={disabled}
            max={influence.maximum}
            min={influence.minimum}
            onValueChange={([next]) => {
              if (next !== undefined) {
                onChange({ ...settings, promptInfluence: next });
              }
            }}
            scale={{ mode: "major", majorStep: 0.25 }}
            step={0.01}
            value={[value]}
          />
        </div>
      ) : null}
      <Node.Action
        disabled={disabled}
        onClick={() => onChange({})}
        shape="text"
      >
        Reset audio settings
      </Node.Action>
    </>
  );
}
