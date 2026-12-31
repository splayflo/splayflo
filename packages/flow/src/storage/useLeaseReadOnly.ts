import { usePresentationMode } from "@/editor/FlowInteractionContext";
import { useLeaseStatus } from "./useLeaseStatus";

/**
 * True in a presentation, or while this tab only reads the open canvas: its lease is `reader`
 * (another tab holds the canvas) or `stale` (it is reloading the copy that
 * tab saved). An opening lease, an owner, and no lease at all are not
 * read-only (spec §8).
 */
export function useLeaseReadOnly(): boolean {
  const status = useLeaseStatus();
  const presentation = usePresentationMode();
  return presentation || status === "reader" || status === "stale";
}
