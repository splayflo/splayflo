import { resolvesWithin } from "@splayflo/flow";

/**
 * `idle`, bounded. A wait that runs out, or an `idle` that rejects, reads as
 * a failure, so a leave path stops with "Leave anyway" instead of hanging: an
 * IndexedDB request can stall, notably in WebKit.
 */
export async function idleWithin(
  idle: () => Promise<{ failed: boolean }>,
  ms: number
): Promise<{ failed: boolean }> {
  const answer: { value: { failed: boolean } } = { value: { failed: true } };
  const settled = idle().then(
    (value) => {
      answer.value = value;
    },
    () => undefined
  );
  return (await resolvesWithin(settled, ms)) ? answer.value : { failed: true };
}
