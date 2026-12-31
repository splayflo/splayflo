import type { ModelCapabilities } from "@splayflo/models";
import { imageRoleDurationLimit } from "@splayflo/models/contracts/routing/imageRoleDurationLimit";
import type { RoutingOperation } from "@splayflo/models/contracts/types";
import { ExpandBlock, Node } from "@splayflo/uikit";
import { AnimatePresence } from "motion/react";
import { contractDurationChoices } from "./settings/contractDurationChoices";
import { contractDurationRange } from "./settings/contractDurationRange";
import { DurationField } from "./settings/DurationField";
import { FIELD_LABEL_CLASS } from "./settings/fieldLabelClass";
import { orderResolutionOptions } from "./settings/orderResolutionOptions";
import { SegmentedField } from "./settings/SegmentedField";
import type { LlmVideoSettings } from "./types";

function SettingConflict(props: {
  message?: string;
  action: string;
  disabled: boolean;
  onReset: () => void;
}) {
  return (
    <AnimatePresence initial={false}>
      {props.message ? (
        <ExpandBlock key="conflict">
          <div className="pt-2">
            <Node.StatusPanel tone="warning">
              <p>{props.message}</p>
              <Node.Action
                disabled={props.disabled}
                onClick={props.onReset}
                shape="text"
                tone="inherit"
              >
                {props.action}
              </Node.Action>
            </Node.StatusPanel>
          </div>
        </ExpandBlock>
      ) : null}
    </AnimatePresence>
  );
}

export function LlmVideoOutputSettings(props: {
  operation?: RoutingOperation;
  capabilities?: ModelCapabilities["video"];
  settings: LlmVideoSettings;
  durationFromCamera?: number;
  hasLastFrame?: boolean;
  disabled: boolean;
  disabledMediaSettingKeys?: readonly string[];
  onChange: (patch: Partial<LlmVideoSettings>) => void;
}) {
  const { operation, capabilities, settings } = props;
  const duration = operation?.settings.duration;
  const resolution = operation?.settings.resolution;
  const legacyDuration =
    !operation && capabilities?.settings.includes("duration");
  const legacyResolution =
    !operation && capabilities?.settings.includes("resolution");
  const cameraDuration =
    operation?.strategy.id === "camera-motion" || legacyDuration
      ? props.durationFromCamera
      : undefined;
  const durationDefault =
    duration?.default.kind === "value" &&
    typeof duration.default.value === "number"
      ? duration.default.value
      : undefined;
  const durationChoices = duration
    ? contractDurationChoices(duration)
    : (capabilities?.durationsSeconds ?? []);
  const durationRange = duration ? contractDurationRange(duration) : undefined;
  const lastFrameLimit = props.hasLastFrame
    ? imageRoleDurationLimit(operation?.constraints.lastFrame)
    : undefined;
  const durationLabel =
    operation?.operationId === "video-extend"
      ? "Additional duration"
      : "Duration";
  const savedDuration = settings.duration;
  let durationConflict: string | undefined;
  if (operation && savedDuration !== undefined) {
    if (!duration) {
      durationConflict = "This operation does not take a duration.";
    } else if (
      cameraDuration !== undefined &&
      savedDuration !== cameraDuration
    ) {
      durationConflict = `Saved duration of ${savedDuration}s conflicts with the camera path.`;
    } else if (
      (lastFrameLimit !== undefined && savedDuration > lastFrameLimit) ||
      (durationRange
        ? savedDuration < durationRange.min || savedDuration > durationRange.max
        : !durationChoices.includes(savedDuration))
    ) {
      durationConflict = `${savedDuration}s is unavailable for these inputs.`;
    }
  }
  const resolutionDefault =
    resolution?.default.kind === "value" &&
    typeof resolution.default.value === "string"
      ? resolution.default.value
      : undefined;
  const resolutions = operation
    ? (resolution?.values?.filter(
        (value): value is string => typeof value === "string"
      ) ?? [])
    : (capabilities?.resolutions ?? []);
  const savedResolution = settings.resolution;
  const resolutionConflict =
    operation &&
    savedResolution !== undefined &&
    !resolutions.includes(savedResolution)
      ? `${savedResolution} is unavailable for this operation.`
      : undefined;
  const durationDisabled =
    props.disabled ||
    props.disabledMediaSettingKeys?.includes("duration") === true;
  const resolutionDisabled =
    props.disabled ||
    props.disabledMediaSettingKeys?.includes("resolution") === true;
  const showDuration = Boolean(duration || legacyDuration);
  const showResolution = Boolean(resolution || legacyResolution);

  return (
    <AnimatePresence initial={false}>
      {showDuration ||
      showResolution ||
      durationConflict ||
      resolutionConflict ? (
        <ExpandBlock key="video-output" reveal="whole">
          <Node.Section
            aria-label="Video output settings"
            className="nodrag nopan flex flex-col gap-3"
            data-slot="llm-video-output-settings"
          >
            <AnimatePresence initial={false}>
              {showDuration || durationConflict ? (
                <ExpandBlock key="duration" reveal="whole">
                  <AnimatePresence initial={false} mode="wait">
                    {cameraDuration !== undefined ? (
                      <ExpandBlock key="camera-duration" reveal="whole">
                        <div
                          className="flex items-baseline justify-between gap-2"
                          data-slot="llm-duration-from-camera"
                        >
                          <span className={FIELD_LABEL_CLASS}>
                            {durationLabel}
                          </span>
                          <span className="text-foreground text-meta tabular-nums">
                            {`${cameraDuration}s · set by the camera path`}
                          </span>
                        </div>
                      </ExpandBlock>
                    ) : showDuration ? (
                      <ExpandBlock key="editable-duration" reveal="whole">
                        <DurationField
                          disabled={durationDisabled}
                          durationsSeconds={durationChoices}
                          label={durationLabel}
                          lastFrameMaximum={lastFrameLimit}
                          onChange={(value) =>
                            props.onChange({ duration: value })
                          }
                          range={durationRange}
                          value={savedDuration ?? durationDefault}
                        />
                      </ExpandBlock>
                    ) : null}
                  </AnimatePresence>
                  <SettingConflict
                    action={
                      cameraDuration === undefined
                        ? "Reset duration"
                        : "Use camera duration"
                    }
                    disabled={durationDisabled}
                    message={durationConflict}
                    onReset={() => props.onChange({ duration: undefined })}
                  />
                </ExpandBlock>
              ) : null}
              {showResolution || resolutionConflict ? (
                <ExpandBlock key="resolution" reveal="whole">
                  <AnimatePresence initial={false}>
                    {showResolution ? (
                      <ExpandBlock key="editable-resolution" reveal="whole">
                        <SegmentedField
                          disabled={resolutionDisabled}
                          exactOptions={resolution !== undefined}
                          label="Resolution"
                          onChange={(value) =>
                            props.onChange({ resolution: value })
                          }
                          options={orderResolutionOptions(resolutions)}
                          value={savedResolution ?? resolutionDefault}
                        />
                      </ExpandBlock>
                    ) : null}
                  </AnimatePresence>
                  <SettingConflict
                    action={
                      resolutionDefault
                        ? `Use ${resolutionDefault}`
                        : "Reset resolution"
                    }
                    disabled={resolutionDisabled}
                    message={resolutionConflict}
                    onReset={() => props.onChange({ resolution: undefined })}
                  />
                </ExpandBlock>
              ) : null}
            </AnimatePresence>
          </Node.Section>
        </ExpandBlock>
      ) : null}
    </AnimatePresence>
  );
}
