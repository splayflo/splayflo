import { parseModelRef } from "@splayflo/models";
import type { VersionDetails } from "@splayflo/uikit";
import type { GenerationMeta } from "@/llmHistory/types";
import { formatRunDuration } from "./formatRunDuration";
import { formatRunSettings } from "./formatRunSettings";

/**
 * Display strings for the version picker's rows and card. `settingLabels`
 * names a node's operation settings; see formatRunSettings.
 */
export function versionDetailsFor(
  version: {
    gen: GenerationMeta;
    startedAt: number;
    finishedAt: number;
  },
  settingLabels?: Readonly<Record<string, string>>
): VersionDetails {
  const { gen } = version;
  const host = parseModelRef(gen.modelRef)?.host;
  const settings = formatRunSettings(gen, settingLabels);
  return {
    model: gen.modelName,
    ...(host === undefined ? {} : { host }),
    operation: gen.operation,
    ...(gen.endpoint === undefined ? {} : { endpoint: gen.endpoint }),
    ...(settings === undefined ? {} : { settings }),
    started: new Date(version.startedAt).toLocaleString(),
    took: formatRunDuration(version.finishedAt - version.startedAt),
    mock: gen.mock,
  };
}
