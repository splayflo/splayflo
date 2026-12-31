import type {
  ImageSettingKey,
  ModelCapabilities,
  SettingDomain,
  VideoSettingKey,
} from "@splayflo/models";
import { NANO_BANANA_3_MODEL } from "@splayflo/models/contracts/models/fal/nanoBanana3";
import {
  isSunoAudioModelRef,
  SUNO_MUSIC_MODEL_REF,
  SUNO_SOUNDS_MODEL_REF,
} from "@splayflo/models/contracts/models/kie/sunoAudio";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  ExpandBlock,
  Label,
  Node,
  SegmentedControl,
  Slider,
  Switch,
} from "@splayflo/uikit";
import { ChevronDown as ChevronDownIcon } from "@splayflo/uikit/icons";
import { AnimatePresence } from "motion/react";
import { cn } from "@/utils/cn";
import { applyLlmSamplingPreset } from "./applyLlmSamplingPreset";
import { deriveLlmSamplingState } from "./deriveLlmSamplingState";
import { LlmVideoOutputSettings } from "./LlmVideoOutputSettings";
import { PRESET_ASPECT_RATIOS } from "./llmSettingsOptions";
import { ratioTileItem } from "./ratioTileItem";
import { roundToStep } from "./roundToStep";
import { AudioOutputSettings } from "./settings/AudioOutputSettings";
import { AudioSettings } from "./settings/AudioSettings";
import { SETTING_HINTS } from "./settings/constants";
import { FIELD_LABEL_CLASS } from "./settings/fieldLabelClass";
import { MediaContractField } from "./settings/MediaContractField";
import { orderQualityOptions } from "./settings/orderQualityOptions";
import { orderResolutionOptions } from "./settings/orderResolutionOptions";
import { orderSettingOptions } from "./settings/orderSettingOptions";
import { RatioTileField } from "./settings/RatioTileField";
import { SeedField } from "./settings/SeedField";
import { SegmentedField } from "./settings/SegmentedField";
import { SunoMusicSettings } from "./settings/SunoMusicSettings";
import { settingValueLabel } from "./settings/settingValueLabel";
import type {
  LlmImageSettings,
  LlmModality,
  LlmModalitySettings,
  LlmTextSettings,
  LlmVideoSettings,
} from "./types";

type LlmSettingsSectionProps = {
  operation?: import("@splayflo/models/contracts/types").RoutingOperation;
  modality: LlmModality;
  modelRef?: string;
  capabilities?: ModelCapabilities;
  settings: LlmModalitySettings;
  stopNotice?: string;
  /** A wired camera path's length, which the clip takes instead. */
  durationFromCamera?: number;
  hasLastFrame?: boolean;
  open: boolean;
  disabled: boolean;
  disabledMediaSettingKeys?: readonly string[];
  /** Replace exposes only output size controls and resets them on the card. */
  imageOutputOnly?: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (
    next: LlmModalitySettings,
    chosen?: {
      modality: "text" | "image" | "video" | "audio";
      keys: readonly string[];
    }
  ) => void;
};

const TEXT_SEGMENT_ITEMS = [
  { value: "default", label: "Default" },
  { value: "precise", label: "Precise" },
  { value: "balanced", label: "Balanced" },
  { value: "creative", label: "Creative" },
  { value: "custom", label: "Custom", disabled: true },
];

/** Matches Node.SectionTitle so section headings share one scale. */
const SUBHEAD_CLASS = "text-section uppercase";

function SliderField(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  disabled: boolean;
  hint?: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className={FIELD_LABEL_CLASS}>{props.label}</span>
        <span className="text-foreground text-meta tabular-nums">
          {props.value.toFixed(2)}
        </span>
      </div>
      <Slider
        aria-label={props.label}
        disabled={props.disabled}
        max={props.max}
        min={props.min}
        onValueChange={(values) => {
          const next = values[0];
          if (next !== undefined) {
            props.onChange(roundToStep(next, props.step));
          }
        }}
        scale={{ mode: "major", majorStep: props.max / 4 }}
        step={props.step}
        value={[props.value]}
      />
      {props.hint === undefined ? null : (
        <p className={cn(FIELD_LABEL_CLASS, "leading-snug")}>{props.hint}</p>
      )}
    </div>
  );
}

function TextSamplingControls(props: {
  text: LlmTextSettings;
  disabled: boolean;
  onChange: (next: LlmTextSettings) => void;
}) {
  const state = deriveLlmSamplingState(props.text);
  const updateField = (field: keyof LlmTextSettings, value: number) =>
    props.onChange({ ...props.text, [field]: value });

  return (
    <>
      <SegmentedControl
        disabled={props.disabled}
        items={TEXT_SEGMENT_ITEMS}
        onValueChange={(value) => {
          const next = applyLlmSamplingPreset(value);
          if (next !== undefined) {
            props.onChange(next);
          }
        }}
        value={state}
      />
      {/* The hint's pl-2.5 = segment track padding + item padding, so it lines up
          with the "Default" label above it rather than with the track edge. */}
      <AnimatePresence initial={false}>
        {state === "default" ? (
          <ExpandBlock key="sampling-default">
            <p className={cn(FIELD_LABEL_CLASS, "pl-2.5 leading-snug")}>
              Using provider defaults. Pick a preset to customize.
            </p>
          </ExpandBlock>
        ) : (
          <ExpandBlock
            className="flex flex-col gap-3 border-glass-inset-border border-t pt-3"
            key="sampling-custom"
          >
            <SliderField
              disabled={props.disabled}
              label="Temperature"
              max={2}
              min={0}
              onChange={(value) => updateField("temperature", value)}
              step={0.05}
              value={props.text.temperature ?? 0}
            />
            <SliderField
              disabled={props.disabled}
              hint="Compounds with temperature — adjust one, not both."
              label="Top-p"
              max={1}
              min={0}
              onChange={(value) => updateField("topP", value)}
              step={0.01}
              value={props.text.topP ?? 1}
            />
            <SliderField
              disabled={props.disabled}
              label="Frequency penalty"
              max={2}
              min={0}
              onChange={(value) => updateField("frequencyPenalty", value)}
              step={0.05}
              value={props.text.frequencyPenalty ?? 0}
            />
            <SliderField
              disabled={props.disabled}
              label="Presence penalty"
              max={2}
              min={0}
              onChange={(value) => updateField("presencePenalty", value)}
              step={0.05}
              value={props.text.presencePenalty ?? 0}
            />
          </ExpandBlock>
        )}
      </AnimatePresence>
    </>
  );
}

const IMAGE_OUTPUT_KEYS = [
  "aspectRatio",
  "imageSize",
  "imageResolution",
  "resolution",
  "quality",
];

export function LlmSettingsSection(props: LlmSettingsSectionProps) {
  const switchesAspectRatio = props.operation?.selectionPolicy.outputs.some(
    (output) =>
      output.modality === "video" &&
      (output.transitionOperationId !== undefined ||
        output.referenceOperationId !== undefined)
  );
  const operationSettings = props.operation?.settings;
  // Keep the field's presence boundary mounted when a frame determines the ratio.
  const operationSettingsWithRatioSlot = switchesAspectRatio
    ? { ...operationSettings, aspectRatio: operationSettings?.aspectRatio }
    : operationSettings;
  const text = props.settings.text ?? {};
  const textValues: Readonly<Record<string, string | number | undefined>> =
    text;
  const effort =
    props.modality === "text" ? operationSettings?.effort : undefined;

  const image = props.settings.image ?? {};
  const video = props.settings.video ?? {};
  const updateImage = (patch: Partial<LlmImageSettings>) =>
    props.onChange(
      { ...props.settings, image: { ...image, ...patch } },
      { modality: "image", keys: Object.keys(patch) }
    );
  const updateVideo = (patch: Partial<LlmVideoSettings>) =>
    props.onChange(
      { ...props.settings, video: { ...video, ...patch } },
      { modality: "video", keys: Object.keys(patch) }
    );
  const renders = (key: ImageSettingKey) =>
    props.capabilities?.settings.includes(key) === true;
  const rendersVideo = (key: VideoSettingKey) =>
    props.capabilities?.video?.settings.includes(key) === true;

  const renderTextField = (key: string, domain: SettingDomain) => {
    const options = (domain.values ?? []).filter(
      (item): item is string => typeof item === "string"
    );
    if (domain.type !== "string" || options.length === 0) {
      return null;
    }
    const saved = textValues[key];
    return (
      <SegmentedField
        disabled={props.disabled}
        exactOptions={
          key !== "effort" || domain.default.kind !== "provider-default"
        }
        hint={SETTING_HINTS[key]}
        key={key}
        label={key === "effort" ? "Effort" : key}
        onChange={(next) =>
          props.onChange(
            { ...props.settings, text: { ...text, [key]: next } },
            { modality: "text", keys: [key] }
          )
        }
        optionLabel={(value) =>
          key === "effort" && value === "auto" ? "Auto" : value
        }
        options={orderSettingOptions(options)}
        value={
          typeof saved === "string"
            ? saved
            : domain.default.kind === "value" &&
                typeof domain.default.value === "string"
              ? domain.default.value
              : undefined
        }
      />
    );
  };

  const imageSizeFollowsSource =
    props.modality === "image" &&
    props.operation?.strategy.id === "reference-images" &&
    operationSettings?.imageSize?.default.kind === "provider-default" &&
    operationSettings.imageResolution !== undefined &&
    image.imageSize === undefined;
  const renderContractMediaField = (key: string, domain: SettingDomain) => {
    const modality = props.modality === "video" ? "video" : "image";
    const saved: Readonly<
      Record<string, string | number | boolean | undefined>
    > = props.settings[modality] ?? {};
    const pngRequired =
      modality === "image" &&
      key === "outputFormat" &&
      props.operation?.modelRef === NANO_BANANA_3_MODEL &&
      image.background === "transparent";
    return (
      <MediaContractField
        disabled={
          props.disabled ||
          props.disabledMediaSettingKeys?.includes(key) === true ||
          (key === "imageResolution" && imageSizeFollowsSource)
        }
        domain={pngRequired ? { ...domain, values: ["png"] } : domain}
        exposeDefault={modality === "image" && IMAGE_OUTPUT_KEYS.includes(key)}
        key={key}
        modality={modality}
        saved={saved[key]}
        settingKey={key}
        update={(next) => {
          if (
            props.operation?.modelRef === NANO_BANANA_3_MODEL &&
            key === "background" &&
            next === "transparent"
          ) {
            updateImage({ background: next, outputFormat: "png" });
            return;
          }
          props.onChange(
            { ...props.settings, [modality]: { ...saved, [key]: next } },
            { modality, keys: [key] }
          );
        }}
      />
    );
  };
  const imageSizes = renders("imageSize")
    ? props.capabilities?.imageSizes
    : undefined;
  const qualities = renders("quality")
    ? props.capabilities?.qualities
    : undefined;
  const imageOutputFields =
    props.modality === "image" && operationSettings
      ? IMAGE_OUTPUT_KEYS.flatMap((key) => {
          const domain = operationSettings[key];
          return domain ? [renderContractMediaField(key, domain)] : [];
        })
      : null;
  const showFixedImageSize =
    props.operation?.strategy.id === "reference-images" &&
    imageOutputFields?.length === 0 &&
    !props.imageOutputOnly;
  const imageOutput = props.modality === "image" && (
    <AnimatePresence initial={false}>
      {imageOutputFields?.length ||
      showFixedImageSize ||
      (!props.operation &&
        (renders("aspectRatio") || imageSizes || qualities)) ? (
        <ExpandBlock key="image-output" reveal="whole">
          <Node.Section
            aria-label="Image output settings"
            className="nodrag nopan flex flex-col gap-3"
            data-slot="llm-image-output-settings"
          >
            {imageOutputFields ?? (
              <>
                {renders("aspectRatio") ? (
                  <RatioTileField
                    disabled={props.disabled}
                    label="Aspect ratio"
                    onChange={(value) => updateImage({ aspectRatio: value })}
                    // A ratio is a free-form W:H many models accept without
                    // publishing a list, so common presets stand in for one.
                    options={
                      props.capabilities?.aspectRatios ?? PRESET_ASPECT_RATIOS
                    }
                    value={image.aspectRatio}
                  />
                ) : null}
                {imageSizes?.length ? (
                  // fal's named sizes (`square_hd`, `portrait_4_3`) are shapes
                  // and get tiles; a resolution list (`1K`, `2K`) has no shape
                  // and stays a segmented track.
                  imageSizes.every(
                    (size) =>
                      size === "auto" || ratioTileItem(size).ratio !== undefined
                  ) ? (
                    <RatioTileField
                      disabled={props.disabled}
                      label="Size"
                      onChange={(value) => updateImage({ imageSize: value })}
                      options={imageSizes}
                      value={image.imageSize}
                    />
                  ) : (
                    <SegmentedField
                      disabled={props.disabled}
                      label={
                        imageSizes.every((size) => /^\d+K$/i.test(size))
                          ? "Resolution"
                          : "Size"
                      }
                      onChange={(value) => updateImage({ imageSize: value })}
                      options={orderResolutionOptions(imageSizes)}
                      value={image.imageSize}
                    />
                  )
                ) : null}
                {qualities?.length ? (
                  <SegmentedField
                    disabled={props.disabled}
                    label="Quality"
                    onChange={(value) => updateImage({ quality: value })}
                    options={orderQualityOptions(qualities)}
                    value={image.quality}
                  />
                ) : null}
              </>
            )}
            {imageSizeFollowsSource && !props.imageOutputOnly ? (
              <p className={FIELD_LABEL_CLASS}>
                Auto follows the source size. Choose a size preset to set
                resolution.
              </p>
            ) : null}
            {showFixedImageSize ? (
              <p className={FIELD_LABEL_CLASS}>Size is set by the model.</p>
            ) : null}
            {props.imageOutputOnly && (
              <Node.Action
                disabled={props.disabled}
                onClick={() => props.onChange({ ...props.settings, image: {} })}
                shape="text"
              >
                Reset image settings
              </Node.Action>
            )}
          </Node.Section>
        </ExpandBlock>
      ) : null}
    </AnimatePresence>
  );

  if (props.imageOutputOnly) {
    return imageOutput;
  }

  return (
    <Collapsible onOpenChange={props.onOpenChange} open={props.open}>
      {imageOutput}
      {props.modelRef === SUNO_MUSIC_MODEL_REF ? (
        <SunoMusicSettings
          disabled={props.disabled}
          onChange={(patch) =>
            props.onChange({
              ...props.settings,
              sunoMusic: { ...props.settings.sunoMusic, ...patch },
            })
          }
          operation={props.operation}
          settings={props.settings.sunoMusic ?? {}}
        />
      ) : props.modality === "audio" ? (
        <AudioOutputSettings
          disabled={props.disabled}
          onChange={(patch) =>
            props.modelRef === SUNO_SOUNDS_MODEL_REF
              ? props.onChange({
                  ...props.settings,
                  sunoSounds: {
                    ...props.settings.sunoSounds,
                    loop: patch.loop,
                  },
                })
              : props.onChange(
                  {
                    ...props.settings,
                    audio: { ...props.settings.audio, ...patch },
                  },
                  { modality: "audio", keys: Object.keys(patch) }
                )
          }
          operation={props.operation}
          settings={
            (props.modelRef === SUNO_SOUNDS_MODEL_REF
              ? props.settings.sunoSounds
              : props.settings.audio) ?? {}
          }
        />
      ) : null}
      {props.modality === "video" ? (
        <LlmVideoOutputSettings
          capabilities={props.capabilities?.video}
          disabled={props.disabled}
          disabledMediaSettingKeys={props.disabledMediaSettingKeys}
          durationFromCamera={props.durationFromCamera}
          hasLastFrame={props.hasLastFrame}
          onChange={updateVideo}
          operation={props.operation}
          settings={video}
        />
      ) : null}
      <AnimatePresence initial={false}>
        {effort && effort.type === "string" && effort.values?.length ? (
          <ExpandBlock key="effort" reveal="whole">
            <Node.Section className="nodrag nopan">
              {renderTextField("effort", effort)}
            </Node.Section>
          </ExpandBlock>
        ) : null}
      </AnimatePresence>
      <Node.Section className="nodrag nopan pb-2.5">
        <CollapsibleTrigger className={SUBHEAD_CLASS}>
          Settings
          <ChevronDownIcon
            aria-hidden
            className="h-3 w-3 transition-transform"
          />
        </CollapsibleTrigger>
      </Node.Section>
      <CollapsibleContent
        className="overflow-visible data-[state=closed]:block"
        forceMount
      >
        <AnimatePresence initial={false}>
          {props.open ? (
            <ExpandBlock key="settings" reveal="whole">
              <AnimatePresence initial={false}>
                {props.stopNotice === undefined ? null : (
                  <ExpandBlock key="stop-notice">
                    <Node.Section className="nodrag nopan pt-0 pb-3">
                      <Node.StatusPanel tone="muted">
                        {props.stopNotice}
                      </Node.StatusPanel>
                    </Node.Section>
                  </ExpandBlock>
                )}
              </AnimatePresence>
              <Node.Section className="nodrag nopan flex flex-col gap-3 pt-0">
                {props.modality === "audio" &&
                !isSunoAudioModelRef(props.modelRef) ? (
                  <AudioSettings
                    disabled={props.disabled}
                    onChange={(audio) =>
                      props.onChange({ ...props.settings, audio })
                    }
                    operation={props.operation}
                    settings={props.settings.audio ?? {}}
                  />
                ) : null}
                {props.modality === "text" ? (
                  <TextSamplingControls
                    disabled={props.disabled}
                    onChange={(next) => {
                      // A preset replaces the sampling numbers only; a string-list
                      // choice such as Effort is not one of them.
                      const kept: LlmTextSettings =
                        text.effort === undefined
                          ? {}
                          : { effort: text.effort };
                      props.onChange(
                        { ...props.settings, text: { ...next, ...kept } },
                        { modality: "text", keys: Object.keys(next) }
                      );
                    }}
                    text={text}
                  />
                ) : null}
                {props.modality === "text" && operationSettings
                  ? Object.entries(operationSettings)
                      .filter(([key]) => key !== "effort")
                      .map(([key, domain]) => renderTextField(key, domain))
                  : null}
                {operationSettingsWithRatioSlot &&
                (props.modality === "image" || props.modality === "video") ? (
                  <>
                    {Object.entries(operationSettingsWithRatioSlot).map(
                      ([key, domain]) => {
                        if (
                          (props.modality === "video" &&
                            (key === "duration" || key === "resolution")) ||
                          (props.modality === "image" &&
                            IMAGE_OUTPUT_KEYS.includes(key))
                        ) {
                          return null;
                        }
                        if (domain === undefined) {
                          return (
                            <div className="-mt-3" key={key}>
                              <AnimatePresence initial={false} />
                            </div>
                          );
                        }
                        const field = renderContractMediaField(key, domain);
                        return switchesAspectRatio && key === "aspectRatio" ? (
                          <div className="-mt-3" key={key}>
                            <AnimatePresence initial={false}>
                              <ExpandBlock key="ratio" reveal="whole">
                                <div className="pt-3">{field}</div>
                              </ExpandBlock>
                            </AnimatePresence>
                          </div>
                        ) : (
                          field
                        );
                      }
                    )}
                    <Node.Action
                      disabled={props.disabled}
                      onClick={() =>
                        props.onChange({
                          ...props.settings,
                          [props.modality]: {},
                        })
                      }
                      shape="text"
                    >
                      Reset {props.modality} settings
                    </Node.Action>
                  </>
                ) : null}
                {!props.operation &&
                props.modality === "image" &&
                props.capabilities !== undefined ? (
                  <>
                    {renders("outputFormat") &&
                    props.capabilities.outputFormats !== undefined ? (
                      <SegmentedField
                        disabled={props.disabled}
                        label="Format"
                        onChange={(value) =>
                          updateImage({ outputFormat: value })
                        }
                        options={props.capabilities.outputFormats}
                        value={image.outputFormat}
                      />
                    ) : null}
                    {renders("seed") ? (
                      <SeedField
                        disabled={props.disabled}
                        onChange={(value) => updateImage({ seed: value })}
                        value={image.seed}
                      />
                    ) : null}
                  </>
                ) : null}
                {!props.operation &&
                props.modality === "video" &&
                props.capabilities?.video !== undefined ? (
                  <>
                    {rendersVideo("aspectRatio") ? (
                      <RatioTileField
                        disabled={props.disabled}
                        label="Aspect ratio"
                        onChange={(value) =>
                          updateVideo({ aspectRatio: value })
                        }
                        options={props.capabilities.video.aspectRatios}
                        value={video.aspectRatio}
                      />
                    ) : null}
                    {rendersVideo("promptExpansionMode") &&
                    props.capabilities.video.promptExpansionModes ? (
                      <SegmentedField
                        disabled={props.disabled}
                        exactOptions
                        hint={SETTING_HINTS.promptExpansionMode}
                        label="Prompt expansion"
                        onChange={(value) =>
                          updateVideo({ promptExpansionMode: value })
                        }
                        optionLabel={(option) =>
                          settingValueLabel("promptExpansionMode", option)
                        }
                        options={props.capabilities.video.promptExpansionModes}
                        value={video.promptExpansionMode ?? "balanced"}
                      />
                    ) : null}
                    {rendersVideo("generateAudio") ? (
                      <div className="flex items-center justify-between">
                        <Label htmlFor="llm-settings-audio">Audio</Label>
                        <Switch
                          checked={video.generateAudio ?? true}
                          disabled={props.disabled}
                          id="llm-settings-audio"
                          onCheckedChange={(checked) =>
                            updateVideo({ generateAudio: checked })
                          }
                        />
                      </div>
                    ) : null}
                    {rendersVideo("seed") ? (
                      <SeedField
                        disabled={props.disabled}
                        onChange={(value) => updateVideo({ seed: value })}
                        value={video.seed}
                      />
                    ) : null}
                  </>
                ) : null}
              </Node.Section>
            </ExpandBlock>
          ) : null}
        </AnimatePresence>
      </CollapsibleContent>
    </Collapsible>
  );
}
