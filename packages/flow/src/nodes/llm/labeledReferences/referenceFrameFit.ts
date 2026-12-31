import type { ImageConstraints } from "@splayflo/models/contracts/types";
import type { FrameFit } from "./types";

function tightest(values: readonly (number | undefined)[]): number | undefined {
  const known = values.filter((value) => value !== undefined);
  return known.length > 0 ? Math.min(...known) : undefined;
}

/**
 * The largest reference a model takes, from its known dimension caps
 * (provider, host and application; the tightest wins), so a frame can be
 * drawn within it. Undefined when the model names none.
 */
export function referenceFrameFit(
  constraints: ImageConstraints | undefined
): FrameFit | undefined {
  const caps = [
    constraints?.provider,
    constraints?.host,
    constraints?.application,
  ]
    .map((scope) =>
      scope?.rawDimensions?.kind === "known"
        ? scope.rawDimensions.value
        : undefined
    )
    .filter((cap) => cap !== undefined);
  const maxWidth = tightest(caps.map((cap) => cap.maxWidth));
  const maxHeight = tightest(caps.map((cap) => cap.maxHeight));
  if (maxWidth === undefined && maxHeight === undefined) {
    return;
  }
  return {
    ...(maxWidth === undefined ? {} : { maxWidth }),
    ...(maxHeight === undefined ? {} : { maxHeight }),
  };
}
