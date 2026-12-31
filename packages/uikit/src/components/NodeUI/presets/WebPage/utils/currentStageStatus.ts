import type { WebPageStageStatus } from "@/components/NodeUI/presets/WebPage/WebPageCard.types";

/** A stage's report, with the pair it was about. */
export type StoredStageStatus = { key: string; status: WebPageStageStatus };

/**
 * The stage's status for the pair on screen now. A report about another pair
 * reads as loading, so a new pair is never taken for drawable in the frame
 * before its stage first reports.
 */
export function currentStageStatus(
  stored: StoredStageStatus | null,
  key: string
): WebPageStageStatus {
  return stored !== null && stored.key === key
    ? stored.status
    : { phase: "loading" };
}
