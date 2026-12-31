import type { ImageSettingKey, ModelCapabilities } from "@splayflo/models";
import type { ImageRequest } from "@/core/llm/types";
import type {
  GatewayProviderOption,
  GatewayProviderOptions,
} from "./mapImageSettings";

/** `imageOutputOptions.mimeType` accepts exactly these. `webp` has no entry. */
const MIME_BY_FORMAT: Readonly<Record<string, string>> = {
  png: "image/png",
  jpeg: "image/jpeg",
};

/**
 * `imageOutputOptions` is nested **inside** `imageConfig` in
 * `googleLanguageModelOptions`, not a sibling of it. The gateway forwards the
 * whole object; both keys below were measured as taking effect.
 */
export function mapChatImageSettings(
  req: ImageRequest,
  capabilities: ModelCapabilities
): GatewayProviderOptions | undefined {
  const listed = (key: ImageSettingKey) => capabilities.settings.includes(key);
  const imageConfig: Record<string, GatewayProviderOption> = {};

  if (listed("aspectRatio") && req.aspectRatio !== undefined) {
    imageConfig.aspectRatio = req.aspectRatio;
  }
  if (listed("outputFormat") && req.outputFormat !== undefined) {
    const mimeType = MIME_BY_FORMAT[req.outputFormat];
    if (mimeType !== undefined) {
      imageConfig.imageOutputOptions = { mimeType };
    }
  }

  return Object.keys(imageConfig).length === 0
    ? undefined
    : { google: { imageConfig } };
}
