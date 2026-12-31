import type { ModelCapabilities } from "@splayflo/models";

/**
 * A model can emit video from the chat path, where nothing published describes
 * how to submit it as a job. Refusing before Run is the difference between a
 * visible notice and a provider error on a billed call.
 */
export function videoDescriptorMissing(
  modelId: string,
  capabilities: ModelCapabilities | undefined
): string | null {
  if (capabilities === undefined || capabilities.video !== undefined) {
    return null;
  }
  return `\`${modelId}\` emits video but publishes no video capabilities — it cannot be submitted as a video job`;
}
