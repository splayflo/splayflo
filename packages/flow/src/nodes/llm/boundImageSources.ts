import { acceptsImageInput, type ModelCapabilities } from "@splayflo/models";

/**
 * Trims image wires to what the model is *known* to accept.
 *
 * There is no unverified ceiling. An invented one is the failure mode this
 * function used to have: with no catalog field publishing a count for any
 * image model, a guessed maximum of 1 silently dropped every wire past the
 * first, on every model, with the provider never given the chance to object.
 * That is the same trade `deriveImageCapabilities` already refuses for
 * `acceptsImageInput` - a wrong "yes" costs one failed request carrying the
 * provider's own error, a wrong "no" removes the feature unannounced.
 *
 * So a count is enforced only where one was measured
 * (`verifiedMaxInputImages`); otherwise every wire is sent.
 */
export function boundImageSources<T>(
  sources: readonly T[],
  capabilities: ModelCapabilities | undefined
): { sent: readonly T[]; dropped: readonly T[] } {
  if (capabilities === undefined || !acceptsImageInput(capabilities)) {
    return { sent: [], dropped: sources };
  }
  const max = capabilities.verifiedMaxInputImages;
  if (max === undefined) {
    return { sent: sources, dropped: [] };
  }
  return { sent: sources.slice(0, max), dropped: sources.slice(max) };
}
