import type { SettingDomain } from "@splayflo/models/contracts/types";
import {
  ExpandBlock,
  Node,
  type NodeState,
  SegmentedControl,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@splayflo/uikit";
import { AnimatePresence } from "motion/react";
import * as React from "react";
import { GenerationStatusRow } from "@/nodes/llm/generation/GenerationStatusRow";
import { ModelRefreshAction } from "@/nodes/llm/ModelRefreshAction";
import { FIELD_LABEL_CLASS } from "@/nodes/llm/settings/fieldLabelClass";
import { SegmentedField } from "@/nodes/llm/settings/SegmentedField";
import { TakeOverPanel } from "@/nodes/llm/TakeOverPanel/TakeOverPanel";
import type { VideoObserverNotice } from "@/nodes/llm/useMediaJobBatch/useMediaJobBatch";
import { DATATYPE_SOCKETS } from "@/registry/datatypeSockets.constants";
import { socketStateForRow } from "@/utils/socketStateForRow";
import {
  BIT_DEPTH_LABELS,
  DEFAULT_UPSCALE_MODEL,
  FIDELITY_LABELS,
  GEMINI_RESOLUTION_LABELS,
  PRESET_LABELS,
  PRO_ONLY_BIT_DEPTHS,
  PRO_TIER,
  RESOLUTION_LABELS,
  TIER_LABELS,
  UPSCALE_HINTS,
  UPSCALE_MESSAGES,
} from "./constants";
import { maxScaleRatio } from "./maxScaleRatio";
import { offeredOptions } from "./offeredOptions";
import { scaledSize } from "./scaledSize";
import type {
  EffectiveUpscaleSettings,
  UpscaleStatus,
  VideoUpscaleSettings,
} from "./types";
import { UpscaleNumberField } from "./UpscaleNumberField";

export type VideoUpscaleCardProps = {
  title: React.ReactNode;
  headerActions: React.ReactNode;
  lifted: boolean;
  nodeState: NodeState;
  headerLabel: string;
  inHandle: string;
  outHandle: string;
  inputWired: boolean;
  outputWired: boolean;
  running: boolean;
  sourceSummary: string | null;
  modelRef: string;
  models: readonly { id: string; name: string }[];
  onModelChange: (modelRef: string) => void;
  resolution: string;
  sourceSize: { width: number; height: number } | null;
  /** The upscaler's setting domains; null when the catalog has no upscaler. */
  domains: Readonly<Record<string, SettingDomain>> | null;
  effective: EffectiveUpscaleSettings | null;
  controlsDisabled: boolean;
  onSettingsChange: (patch: VideoUpscaleSettings, label: string) => void;
  cost: string | null;
  largeOutput: boolean;
  /** The line under the controls; carries the unwired prompt too. */
  status: UpscaleStatus | null;
  modelUnavailable?: boolean;
  /** Why the last Stop did not go through; null when it did. */
  stopError: string | null;
  observers: readonly VideoObserverNotice[];
  onObserverAction: (
    jobId: string,
    action: "retryResult" | "checkAgain" | "dismiss"
  ) => void;
  canRender: boolean;
  /** Told whether any number field holds text that is not a number. */
  onInvalidChange?: (invalid: boolean) => void;
  onRender: () => void;
  onStop: (() => void) | undefined;
  /** Take over another device's jobs (sync spec §10); undefined while not offered. */
  onTakeOver: (() => Promise<void>) | undefined;
  /** Whether the batch Take over is offered for is still open: the panel's copy. */
  takeOverRunning: boolean;
  footerLeading: React.ReactNode;
  generationStatus?: string | null;
  onAcknowledgeGeneration?: () => void;
};

const labelOf =
  (labels: Readonly<Record<string, string>>) =>
  (value: string): string =>
    Object.entries(labels).find(([key]) => key === value)?.[1] ?? value;

export function VideoUpscaleCard(props: VideoUpscaleCardProps) {
  const { domains, effective } = props;
  // A number field holding text that is not a number cannot be sent; the
  // card keeps Render off while any does.
  const [invalidFields, setInvalidFields] = React.useState<readonly string[]>(
    []
  );
  const reportInvalid = React.useCallback((id: string, invalid: boolean) => {
    setInvalidFields((current) => {
      const has = current.includes(id);
      if (invalid === has) {
        return current;
      }
      return invalid
        ? [...current, id]
        : current.filter((entry) => entry !== id);
    });
  }, []);
  const anyInvalid = invalidFields.length > 0;
  const { onInvalidChange } = props;
  React.useEffect(() => {
    onInvalidChange?.(anyInvalid);
  }, [anyInvalid, onInvalidChange]);
  const scaleFieldId = `${props.inHandle}-scale`;
  const fpsFieldId = `${props.inHandle}-fps`;
  const reportScaleInvalid = React.useCallback(
    (invalid: boolean) => reportInvalid(scaleFieldId, invalid),
    [reportInvalid, scaleFieldId]
  );
  const reportFpsInvalid = React.useCallback(
    (invalid: boolean) => reportInvalid(fpsFieldId, invalid),
    [reportInvalid, fpsFieldId]
  );

  const ratioMin = domains?.scaleRatio?.minimum ?? 1;
  const ratioCeiling = domains?.scaleRatio?.maximum ?? 1;
  // A source of no size is unknown, as the setting check treats it.
  const knownSize =
    props.sourceSize !== null &&
    props.sourceSize.width > 0 &&
    props.sourceSize.height > 0
      ? props.sourceSize
      : null;
  const ratioMax =
    knownSize === null
      ? ratioCeiling
      : maxScaleRatio(knownSize.width, knownSize.height, ratioCeiling);
  const scaleOffered = ratioMax >= ratioMin;
  const scaled =
    effective?.scaleRatio === undefined || knownSize === null
      ? undefined
      : scaledSize(knownSize.width, knownSize.height, effective.scaleRatio);

  return (
    <Node className="w-80" lifted={props.lifted} state={props.nodeState}>
      <Node.Header>
        <Node.Status hint={UPSCALE_HINTS.node} label={props.headerLabel} />
        {props.title}
        <Node.HeaderActions>{props.headerActions}</Node.HeaderActions>
      </Node.Header>

      <Node.Section>
        <Node.Row
          {...DATATYPE_SOCKETS.video}
          binding="wired"
          handleId={props.inHandle}
          label="Video"
          required
          socketState={socketStateForRow({
            isRunning: props.running,
            isWired: props.inputWired,
          })}
          wiredValue={props.sourceSummary ?? undefined}
        />
      </Node.Section>

      <Node.Section className="nodrag nopan flex flex-col gap-1.5">
        <span className={FIELD_LABEL_CLASS}>Model</span>
        <Select
          disabled={props.controlsDisabled}
          onValueChange={props.onModelChange}
          value={props.modelRef}
        >
          <SelectTrigger aria-label="Model" size="xs">
            <SelectValue>
              {props.models.find((model) => model.id === props.modelRef)
                ?.name ?? props.modelRef}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {props.models.map((model) => (
              <SelectItem key={model.id} value={model.id}>
                {model.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Node.Section>

      <AnimatePresence initial={false}>
        {domains === null ? null : props.modelRef !== DEFAULT_UPSCALE_MODEL ? (
          <ExpandBlock key="gemini-settings" reveal="whole">
            <Node.Section className="nodrag nopan pt-0">
              <SegmentedField
                disabled={props.controlsDisabled}
                exactOptions
                label="Output resolution"
                onChange={(next) =>
                  props.onSettingsChange(
                    { geminiResolution: next },
                    "Change resolution"
                  )
                }
                optionLabel={labelOf(GEMINI_RESOLUTION_LABELS)}
                options={offeredOptions(
                  GEMINI_RESOLUTION_LABELS,
                  domains.targetResolution
                )}
                value={props.resolution}
              />
            </Node.Section>
          </ExpandBlock>
        ) : effective === null ? null : (
          <ExpandBlock key="bytedance-settings" reveal="whole">
            <Node.Section className="nodrag nopan flex flex-col gap-3 pt-0">
              <div className="flex flex-col gap-1.5">
                <span className={FIELD_LABEL_CLASS}>Size</span>
                <SegmentedControl
                  disabled={props.controlsDisabled}
                  items={[
                    { value: "resolution", label: "Resolution" },
                    { value: "scale", label: "Scale", disabled: !scaleOffered },
                  ]}
                  onValueChange={(next) =>
                    props.onSettingsChange(
                      { sizeMode: next === "scale" ? "scale" : "resolution" },
                      "Change size"
                    )
                  }
                  value={effective.sizeMode}
                />
                <p className={FIELD_LABEL_CLASS}>
                  {scaleOffered
                    ? UPSCALE_HINTS.size
                    : UPSCALE_MESSAGES.tooLargeToScale}
                </p>
              </div>

              {effective.sizeMode === "resolution" ? (
                <SegmentedField
                  disabled={props.controlsDisabled}
                  exactOptions
                  label="Output resolution"
                  onChange={(next) =>
                    props.onSettingsChange(
                      { targetResolution: next },
                      "Change resolution"
                    )
                  }
                  optionLabel={labelOf(RESOLUTION_LABELS)}
                  options={offeredOptions(
                    RESOLUTION_LABELS,
                    domains.targetResolution
                  )}
                  value={effective.targetResolution}
                />
              ) : (
                <UpscaleNumberField
                  disabled={props.controlsDisabled}
                  hint={`×${ratioMin} to ×${Math.floor(ratioMax * 100) / 100} for this video`}
                  id={scaleFieldId}
                  label="Scale ratio"
                  onCommit={(next) =>
                    props.onSettingsChange({ scaleRatio: next }, "Change scale")
                  }
                  onInvalidChange={reportScaleInvalid}
                  placeholder="2"
                  suffix={
                    scaled === undefined
                      ? undefined
                      : `≈ ${scaled.width}×${scaled.height}`
                  }
                  value={effective.scaleRatio}
                />
              )}

              <UpscaleNumberField
                disabled={props.controlsDisabled}
                hint={UPSCALE_HINTS.frameRate}
                id={fpsFieldId}
                label="Frame rate"
                onCommit={(next) =>
                  props.onSettingsChange(
                    { targetFps: next },
                    "Change frame rate"
                  )
                }
                onInvalidChange={reportFpsInvalid}
                suffix="fps"
                value={effective.targetFps}
              />

              <SegmentedField
                disabled={props.controlsDisabled}
                exactOptions
                hint={UPSCALE_HINTS.tier}
                label="Tier"
                onChange={(next) =>
                  props.onSettingsChange(
                    { enhancementTier: next },
                    "Change tier"
                  )
                }
                optionLabel={labelOf(TIER_LABELS)}
                options={offeredOptions(TIER_LABELS, domains.enhancementTier)}
                value={effective.enhancementTier}
              />

              <div className="flex flex-col gap-1.5">
                <span className={FIELD_LABEL_CLASS}>Preset</span>
                <Select
                  disabled={props.controlsDisabled}
                  onValueChange={(next) =>
                    props.onSettingsChange(
                      { enhancementPreset: next },
                      "Change preset"
                    )
                  }
                  value={effective.enhancementPreset}
                >
                  <SelectTrigger aria-label="Preset" size="xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {offeredOptions(
                      PRESET_LABELS,
                      domains.enhancementPreset
                    ).map((value) => (
                      <SelectItem key={value} value={value}>
                        {labelOf(PRESET_LABELS)(value)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className={FIELD_LABEL_CLASS}>{UPSCALE_HINTS.preset}</p>
              </div>

              <SegmentedField
                disabled={props.controlsDisabled}
                exactOptions
                hint={UPSCALE_HINTS.fidelity}
                label="Fidelity"
                onChange={(next) =>
                  props.onSettingsChange({ fidelity: next }, "Change fidelity")
                }
                optionLabel={labelOf(FIDELITY_LABELS)}
                options={offeredOptions(FIDELITY_LABELS, domains.fidelity)}
                value={effective.fidelity}
              />

              <div className="flex flex-col gap-1.5">
                <span className={FIELD_LABEL_CLASS}>Color depth</span>
                <SegmentedControl
                  disabled={props.controlsDisabled}
                  items={offeredOptions(BIT_DEPTH_LABELS, domains.bitDepth).map(
                    (value) => ({
                      value,
                      label: labelOf(BIT_DEPTH_LABELS)(value),
                      disabled:
                        PRO_ONLY_BIT_DEPTHS.includes(Number(value)) &&
                        effective.enhancementTier !== PRO_TIER,
                    })
                  )}
                  onValueChange={(next) =>
                    props.onSettingsChange(
                      { bitDepth: Number(next) },
                      "Change color depth"
                    )
                  }
                  value={String(effective.bitDepth)}
                />
                <p className={FIELD_LABEL_CLASS}>{UPSCALE_HINTS.bitDepth}</p>
              </div>
            </Node.Section>
          </ExpandBlock>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {props.cost === null ? null : (
          <ExpandBlock key="estimate">
            <Node.Section className="pt-0">
              <p className="text-meta text-muted-foreground tabular-nums">
                {props.cost}
              </p>
            </Node.Section>
          </ExpandBlock>
        )}

        {props.largeOutput ? (
          <ExpandBlock key="large-output">
            <Node.Section className="pt-0">
              <Node.StatusPanel tone="warning">
                {UPSCALE_MESSAGES.largeOutput}
              </Node.StatusPanel>
            </Node.Section>
          </ExpandBlock>
        ) : null}

        {props.status === null ? null : (
          <ExpandBlock key="status">
            <Node.Section className="pt-0">
              <Node.StatusPanel tone={props.status.tone}>
                {props.status.text}
                <ModelRefreshAction
                  output="video"
                  show={Boolean(props.modelUnavailable)}
                />
              </Node.StatusPanel>
            </Node.Section>
          </ExpandBlock>
        )}
      </AnimatePresence>

      {props.stopError === null ? null : (
        <Node.Section className="pt-0">
          <Node.StatusPanel tone="danger">{props.stopError}</Node.StatusPanel>
        </Node.Section>
      )}

      {props.onTakeOver === undefined ? null : (
        <Node.Section className="pt-0">
          <TakeOverPanel
            onTakeOver={props.onTakeOver}
            running={props.takeOverRunning}
          />
        </Node.Section>
      )}

      {props.observers.map((observer) => (
        <Node.Section className="pt-0" key={observer.jobId}>
          <Node.StatusPanel tone="warning">
            {`Video job ${observer.issue.replaceAll("_", " ")}`}
            <span className="mt-1 flex gap-2">
              {observer.canRetryResult ? (
                <Node.Action
                  onClick={() =>
                    props.onObserverAction(observer.jobId, "retryResult")
                  }
                  shape="text"
                  tone="inherit"
                >
                  Retry result
                </Node.Action>
              ) : null}
              {observer.canCheckAgain ? (
                <Node.Action
                  onClick={() =>
                    props.onObserverAction(observer.jobId, "checkAgain")
                  }
                  shape="text"
                  tone="inherit"
                >
                  Check again
                </Node.Action>
              ) : null}
              {observer.canDismiss ? (
                <Node.Action
                  onClick={() =>
                    props.onObserverAction(observer.jobId, "dismiss")
                  }
                  shape="text"
                  tone="inherit"
                >
                  Dismiss
                </Node.Action>
              ) : null}
            </span>
          </Node.StatusPanel>
        </Node.Section>
      ))}

      <Node.Section>
        <Node.OutputRow
          {...DATATYPE_SOCKETS.video}
          handleId={props.outHandle}
          label="Video"
          socketState={socketStateForRow({
            isRunning: false,
            isWired: props.outputWired,
          })}
        />
      </Node.Section>

      <GenerationStatusRow
        label={props.generationStatus}
        onAcknowledge={props.onAcknowledgeGeneration}
      />
      <Node.RunFooter
        canRun={props.canRender && !anyInvalid}
        isRunning={props.running}
        leading={props.footerLeading}
        onRun={props.onRender}
        onStop={props.onStop}
        runLabel="Render"
        runningLabel="Rendering…"
      />
    </Node>
  );
}
