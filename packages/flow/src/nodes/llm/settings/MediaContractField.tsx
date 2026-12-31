import type { SettingDomain } from "@splayflo/models";
import { Label, Switch } from "@splayflo/uikit";
import { useId } from "react";
import { ratioTileItem } from "@/nodes/llm/ratioTileItem";
import {
  IMAGE_MODALITY,
  IMAGE_QUALITY_SETTING_KEY,
  PROMPT_EXPANSION_DISPLAY_ORDER,
  SETTING_HINTS,
} from "./constants";
import { orderQualityOptions } from "./orderQualityOptions";
import { orderResolutionOptions } from "./orderResolutionOptions";
import { RatioTileField } from "./RatioTileField";
import { SeedField } from "./SeedField";
import { SegmentedField } from "./SegmentedField";
import { settingValueLabel } from "./settingValueLabel";

const MEDIA_SETTING_LABELS: Readonly<Record<string, string>> = {
  aspectRatio: "Aspect ratio",
  background: "Background",
  imageSize: "Size",
  imageResolution: "Resolution",
  outputFormat: "Format",
  quality: "Quality",
  resolution: "Resolution",
  framesBetween: "Frame rate",
  loop: "Loop",
  seed: "Seed",
  generateAudio: "Audio",
  expandPrompt: "Prompt expansion",
  promptExpansionMode: "Prompt expansion",
  reasoningLevel: "Reasoning",
};

export function MediaContractField({
  settingKey: key,
  domain,
  saved,
  modality,
  disabled,
  exposeDefault = false,
  update,
}: {
  settingKey: string;
  domain: SettingDomain;
  saved: string | number | boolean | undefined;
  modality: "image" | "video";
  disabled: boolean;
  exposeDefault?: boolean;
  update: (value: string | number | boolean | undefined) => void;
}) {
  const settingId = useId();
  const label = MEDIA_SETTING_LABELS[key] ?? key;
  const value =
    saved ??
    (domain.default.kind === "value" ? domain.default.value : undefined);
  if (key === "seed") {
    return (
      <SeedField
        disabled={disabled}
        onChange={update}
        value={typeof value === "number" ? value : undefined}
      />
    );
  }
  if (domain.type === "boolean") {
    // A provider default has no truthful on/off state to show.
    if (domain.default.kind !== "value") {
      return null;
    }
    return (
      <div className="flex items-center justify-between" key={key}>
        <Label htmlFor={settingId}>{label}</Label>
        <Switch
          checked={value === true}
          disabled={disabled}
          id={settingId}
          onCheckedChange={(checked) => update(checked)}
        />
      </div>
    );
  }
  if (domain.type === "integer" && domain.values?.length) {
    const choices = domain.values.flatMap((item) =>
      typeof item === "number" ? [String(item)] : []
    );
    return (
      <SegmentedField
        disabled={disabled}
        exactOptions
        hint={SETTING_HINTS[key]}
        label={label}
        onChange={(next) =>
          update(next === undefined ? undefined : Number(next))
        }
        optionLabel={(option) => settingValueLabel(key, Number(option))}
        options={choices}
        value={typeof value === "number" ? String(value) : undefined}
      />
    );
  }
  const options = domain.values?.filter(
    (item): item is string => typeof item === "string"
  );
  if (!options?.length) {
    return null;
  }
  const offersDefault =
    exposeDefault &&
    domain.default.kind === "provider-default" &&
    !options.includes("auto");
  const stringLabel =
    modality === "image" &&
    key === "imageSize" &&
    options.every((option) => /^\d+K$/i.test(option))
      ? "Resolution"
      : (MEDIA_SETTING_LABELS[key] ?? key);
  // Sizes and ratios are shapes; a shape per option fits the
  // card, where a raw `landscape_16_9` track runs off its edge.
  if (
    options.every(
      (option) => option === "auto" || ratioTileItem(option).ratio !== undefined
    )
  ) {
    return (
      <RatioTileField
        disabled={disabled}
        exactOptions={!offersDefault}
        label={stringLabel}
        onChange={update}
        options={options}
        value={typeof value === "string" ? value : undefined}
      />
    );
  }
  const displayOptions =
    key === "resolution" || key === "imageResolution" || key === "imageSize"
      ? orderResolutionOptions(options)
      : options;
  return (
    <SegmentedField
      disabled={disabled}
      exactOptions={!offersDefault}
      hint={SETTING_HINTS[key]}
      label={stringLabel}
      onChange={update}
      optionLabel={(option) => settingValueLabel(key, option)}
      options={
        key === "promptExpansionMode"
          ? PROMPT_EXPANSION_DISPLAY_ORDER.filter((option) =>
              options.includes(option)
            )
          : key === IMAGE_QUALITY_SETTING_KEY && modality === IMAGE_MODALITY
            ? orderQualityOptions(options)
            : displayOptions
      }
      value={typeof value === "string" ? value : undefined}
    />
  );
}
