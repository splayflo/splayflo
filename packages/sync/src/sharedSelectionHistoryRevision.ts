import { HISTORY_DOC_KINDS } from "./constants";
import { sharedCanvasRevision } from "./sharedCanvasRevision";
import type { CanvasHistoryRead, HistoryDocKind } from "./types";

/** Prove which version of each History a handoff actually points at. */
export function sharedSelectionHistoryRevision(
  histories: Readonly<Record<HistoryDocKind, CanvasHistoryRead>>
): string | null {
  const versions: unknown[] = [];
  for (const kind of HISTORY_DOC_KINDS) {
    const history = histories[kind];
    if (history.kind === "absent") {
      versions.push([kind, "absent"]);
    } else if (history.kind === "present") {
      const { record } = history;
      const selected = record.versions.find(
        (version) => version.id === record.selectedVersionId
      );
      if (record.selectedVersionId !== null && selected === undefined) {
        return null;
      }
      versions.push([kind, "present", selected ?? null]);
    } else {
      return null;
    }
  }
  return sharedCanvasRevision(versions);
}
