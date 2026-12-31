import type {
  ResolvedSetting,
  RoutingOperation,
} from "@splayflo/models/contracts/types";
import { isRecord } from "@/utils/isRecord";
import {
  REPLACE_SETTING_EXPLICIT,
  REPLACE_SETTING_STRING,
  REPLACE_SETTING_VALUE,
} from "./constants";

function explicitOptions(
  domain: RoutingOperation["settings"][string] | undefined
): string[] {
  const values = domain?.values;
  return domain?.type === REPLACE_SETTING_STRING &&
    domain.allowedOrigins.includes(REPLACE_SETTING_EXPLICIT) &&
    values?.every((value): value is string => typeof value === "string")
    ? [...values]
    : [];
}

/** Read the selected edit operation's size presets and any separate resolution tier. */
export function readReplaceResolution(
  operation: RoutingOperation | undefined,
  saved: unknown
): {
  options: string[];
  defaultLabel: string;
  value?: string;
  imageResolution?: string;
  settings: ResolvedSetting[];
  issue?: string;
} {
  const domain = operation?.settings.imageSize;
  const options = explicitOptions(domain);
  const tiers = explicitOptions(operation?.settings.imageResolution);
  const defaultLabel =
    options.length && domain?.default.kind === REPLACE_SETTING_VALUE
      ? `Default: ${domain.default.value}`
      : "Provider default";
  const base = { options, defaultLabel, settings: [] };
  if (saved === undefined || saved === null) {
    return base;
  }
  if (
    !isRecord(saved) ||
    saved.modelRef !== operation?.modelRef ||
    saved.operationId !== operation?.operationId ||
    typeof saved.value !== "string" ||
    !options.includes(saved.value) ||
    (saved.imageResolution !== undefined &&
      !(
        typeof saved.imageResolution === "string" &&
        tiers.includes(saved.imageResolution)
      ))
  ) {
    return {
      ...base,
      issue:
        "The saved resolution is unsupported by this operation. Reset resolution or choose a supported value.",
    };
  }
  const settings: ResolvedSetting[] = [
    { key: "imageSize", value: saved.value, origin: REPLACE_SETTING_EXPLICIT },
  ];
  const imageResolution = saved.imageResolution;
  if (typeof imageResolution === "string") {
    settings.push({
      key: "imageResolution",
      value: imageResolution,
      origin: REPLACE_SETTING_EXPLICIT,
    });
  }
  return { ...base, value: saved.value, imageResolution, settings };
}
