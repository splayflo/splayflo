import type { ModelCapabilities } from "@splayflo/models";
import {
  type MappedImageSettings,
  mapImageSettings,
} from "@/core/llm/adapters/gateway/mapImageSettings";
import type { ImageRequest } from "@/core/llm/types";

export type ImageModelCallOptions = MappedImageSettings & {
  prompt: string | { text: string; images: string[]; mask?: string };
  n: number;
};

/** Everything an image-model call sends except the model and the call settings. */
export function imageModelCallOptions(
  req: ImageRequest,
  capabilities: ModelCapabilities
): ImageModelCallOptions {
  // `toImageModelV3File` splits a `data:` URL itself and keeps the media
  // type, so the data URLs the node sends go through unconverted.
  const prompt =
    req.images !== undefined && req.images.length > 0
      ? {
          text: req.prompt,
          images: [...req.images],
          ...(req.mask === undefined ? {} : { mask: req.mask }),
        }
      : req.prompt;
  return { prompt, n: 1, ...mapImageSettings(req, capabilities) };
}
