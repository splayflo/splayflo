import { isRecord } from "@/utils/isRecord";
import type { SyncPersonEntry } from "./types";

function readSigningOut(
  value: unknown
): SyncPersonEntry["signingOut"] | undefined {
  if (value === null) {
    return null;
  }
  if (isRecord(value) && typeof value.cleared === "boolean") {
    return { cleared: value.cleared };
  }
  return undefined;
}

function readCanvasIds(value: unknown): string[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const ids: string[] = [];
  for (const id of value) {
    if (typeof id !== "string") {
      return null;
    }
    ids.push(id);
  }
  return ids;
}

/**
 * Reads one person's registry entry (sync spec §6) out of parsed JSON. A
 * value that is not exactly an entry, a missing or mistyped field included,
 * answers null: the registry then knows nothing of that person. Never throws.
 */
export function parseSyncPersonEntry(value: unknown): SyncPersonEntry | null {
  if (!isRecord(value)) {
    return null;
  }
  const { hasDatabase, notMine, forgetting } = value;
  const legacySkipped = readCanvasIds(value.legacySkipped);
  const signingOut = readSigningOut(value.signingOut);
  if (
    typeof hasDatabase !== "boolean" ||
    typeof notMine !== "boolean" ||
    typeof forgetting !== "boolean" ||
    legacySkipped === null ||
    signingOut === undefined
  ) {
    return null;
  }
  return { hasDatabase, notMine, legacySkipped, signingOut, forgetting };
}
