import type { ImageTransitionSource } from "@splayflo/uikit";
import type { FlowStorage } from "@/storage/types";
import type { ImageTransitionInput } from "./types";

export async function withImageTransitionSources<T>(
  images: readonly ImageTransitionInput[],
  media: FlowStorage["media"],
  signal: AbortSignal,
  use: (sources: ImageTransitionSource[]) => Promise<T>
): Promise<T> {
  const urls: string[] = [];
  try {
    const sources: ImageTransitionSource[] = [];
    for (const image of images) {
      signal.throwIfAborted();
      const blob = await media.get(image.image.assetId);
      signal.throwIfAborted();
      if (!blob) {
        throw new Error(`${image.name} is no longer stored on this device.`);
      }
      const src = URL.createObjectURL(blob);
      urls.push(src);
      sources.push({ id: image.id, name: image.name, src });
    }
    return await use(sources);
  } finally {
    for (const url of urls) {
      URL.revokeObjectURL(url);
    }
  }
}
