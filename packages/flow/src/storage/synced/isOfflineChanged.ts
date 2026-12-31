import {
  isHistoryDocKind,
  LIST_DOC_ID,
  parseDocId,
  SYNC_OFFLINE_MIN_MS,
} from "@splayflo/sync";

/**
 * Whether a document is marked as changed offline (versions spec §2): its
 * oldest unsent change has waited `SYNC_OFFLINE_MIN_MS` or more. Never the
 * list; never a document with `q:` rows (`held`); never one without a waiting
 * time; never a history under a canvas this device deleted (`canvasDeleted`;
 * the canvas document itself may be marked); never a document of a canvas
 * owed to the server (`owed`) or one the failure rule demoted (`demoted`).
 */
export function isOfflineChanged(input: {
  docId: string;
  held: number;
  waitingSince: number | null;
  now: number;
  canvasDeleted: boolean;
  owed: boolean;
  demoted: boolean;
}): boolean {
  const { docId, held, waitingSince, now, canvasDeleted, owed, demoted } =
    input;
  if (docId === LIST_DOC_ID || held > 0 || waitingSince === null) {
    return false;
  }
  if (owed || demoted) {
    return false;
  }
  const parsed = parseDocId(docId);
  if (parsed === null || (canvasDeleted && isHistoryDocKind(parsed.kind))) {
    return false;
  }
  return now - waitingSince >= SYNC_OFFLINE_MIN_MS;
}
