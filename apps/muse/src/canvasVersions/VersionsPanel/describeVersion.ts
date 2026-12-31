import type { VersionEntry } from "@splayflo/sync";
import { VERSION_PHRASES } from "@/canvasVersions/constants";
import { CONFIRM_BEFORE_THE_RESTORE } from "./constants";
import type { DescribedSide } from "./types";

/** A `restore` version's row: what was restored after it, from its `restored`. */
function restoreSideLabel(
  restored: NonNullable<VersionEntry["restored"]>
): string {
  const phrases = VERSION_PHRASES[restored.device];
  if (restored.reason === "restore") {
    return phrases.beforeUndoingRestore;
  }
  return restored.side === "copy"
    ? phrases.beforeRestoringCopy
    : phrases.beforeRestoringBefore;
}

/**
 * A version's entry in the Versions panel (versions spec §8): its line ("the
 * iPad reconnected", "restored on the Mac") and one row per side it holds. A
 * reconnect's rows are the canvas before the device's changes and the
 * device's copy; a `restore` version's one row is its `before`, named after
 * what was restored after it (its `restored`'s device, not its own).
 */
export function describeVersion(entry: VersionEntry): {
  line: string;
  sides: DescribedSide[];
} {
  const phrases = VERSION_PHRASES[entry.device];
  if (entry.reason === "restore") {
    return {
      line: phrases.restoredOn,
      // `readVersionsReply` leaves out a restore naming nothing restored.
      sides:
        entry.before === null || entry.restored === null
          ? []
          : [
              {
                side: "before",
                label: restoreSideLabel(entry.restored),
                cards: entry.before.cards,
                question: CONFIRM_BEFORE_THE_RESTORE,
              },
            ],
    };
  }
  const sides: DescribedSide[] = [];
  if (entry.before !== null) {
    sides.push({
      side: "before",
      label: phrases.beforeChanges,
      cards: entry.before.cards,
      question: phrases.confirmBefore,
    });
  }
  if (entry.copy !== null) {
    sides.push({
      side: "copy",
      label: phrases.copy,
      cards: entry.copy.cards,
      question: phrases.confirmCopy,
    });
  }
  return { line: phrases.reconnected, sides };
}
