import { loadStageImage } from "@/components/NodeUI/presets/utils/loadStageImage";
import type { ImageTransitionSource } from "./ImageTransition.types";

export async function loadImageTransitionSources(
  sources: readonly ImageTransitionSource[],
  signal: AbortSignal
): Promise<Map<string, HTMLImageElement>> {
  const loaded = await Promise.all(
    sources.map(
      async (source) =>
        [source.id, await loadStageImage(source.src, signal)] satisfies [
          string,
          HTMLImageElement,
        ]
    )
  );
  signal.throwIfAborted();
  return new Map(loaded);
}
