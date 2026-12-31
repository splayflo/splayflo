import type { ImageSettingKey, ModelCapabilities } from "@splayflo/models";
import type { ImageRequest } from "@/core/llm/types";
import { isAspectRatio } from "./isAspectRatio";

export type GatewayProviderOption =
  | string
  | number
  | { [key: string]: GatewayProviderOption };
export type GatewayProviderOptions = Record<
  string,
  { [key: string]: GatewayProviderOption }
>;

export type MappedImageSettings = {
  aspectRatio?: `${number}:${number}`;
  seed?: number;
  providerOptions?: GatewayProviderOptions;
};

const BFL_PREFIX = "bfl/";

/**
 * Only keys the descriptor lists reach the provider. `imageSize` and `quality`
 * have no verified mapping on this path, so no descriptor lists them here and
 * this function has nowhere to put them.
 */
export function mapImageSettings(
  req: ImageRequest,
  capabilities: ModelCapabilities
): MappedImageSettings {
  const listed = (key: ImageSettingKey) => capabilities.settings.includes(key);
  const mapped: MappedImageSettings = {};

  if (
    listed("aspectRatio") &&
    req.aspectRatio !== undefined &&
    isAspectRatio(req.aspectRatio)
  ) {
    mapped.aspectRatio = req.aspectRatio;
  }
  if (listed("seed") && req.seed !== undefined) {
    mapped.seed = req.seed;
  }
  if (
    listed("outputFormat") &&
    req.outputFormat !== undefined &&
    req.model.startsWith(BFL_PREFIX)
  ) {
    mapped.providerOptions = {
      blackForestLabs: { outputFormat: req.outputFormat },
    };
  }

  return mapped;
}
