import type { ImageConstraints } from "@splayflo/models/contracts/types";

/** The shortest published output limit while this image role is in use. */
export function imageRoleDurationLimit(
  constraints: ImageConstraints | undefined
): number | undefined {
  if (!constraints) {
    return undefined;
  }
  const caps = [constraints.provider, constraints.host, constraints.application]
    .map((scope) => scope?.maxOutputDurationSeconds)
    .flatMap((cap) => (cap?.kind === "known" ? [cap.value] : []));
  return caps.length ? Math.min(...caps) : undefined;
}
