import { HISTORY_DOC_KINDS } from "./constants";
import type { HistoryDocKind } from "./types";

/** Whether `kind` names a history document kind: a document id's raw prefix, or a `DocKind` that may be absent. */
export function isHistoryDocKind(
  kind: string | undefined
): kind is HistoryDocKind {
  return HISTORY_DOC_KINDS.some((historyKind) => historyKind === kind);
}
