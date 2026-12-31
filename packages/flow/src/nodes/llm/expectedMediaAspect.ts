import { parseAspectRatio } from "./parseAspectRatio";
import { parseImageSizeAspect } from "./parseImageSizeAspect";
import { readImageBatch } from "./video/readImageBatch";
import { readVideoBatch } from "./video/readVideoBatch";

/**
 * The shape a generate node's media run in flight asked for, read from the
 * open job ledger: each entry's generation record holds the settings the run
 * actually sent, after the model's own filter, a wired model and a reload.
 * Undefined when no batch is open or the run left the shape to the model, or
 * named only a resolution.
 */
export function expectedMediaAspect(
  data: Record<string, unknown>
): { width: number; height: number } | undefined {
  const batch = readImageBatch(data) ?? readVideoBatch(data);
  if (!batch || batch.finalized) {
    return undefined;
  }
  for (const entry of batch.entries) {
    const context =
      entry.state === "settled" ? entry.context : entry.execution.context;
    const settings = context.gen?.settings;
    if (settings === undefined) {
      continue;
    }
    if ("aspectRatio" in settings && typeof settings.aspectRatio === "string") {
      return parseAspectRatio(settings.aspectRatio);
    }
    // Models without an aspect setting (GPT Image, FLUX, Qwen on fal) take
    // the shape from a named size instead.
    if ("imageSize" in settings && typeof settings.imageSize === "string") {
      return parseImageSizeAspect(settings.imageSize);
    }
  }
  return undefined;
}
