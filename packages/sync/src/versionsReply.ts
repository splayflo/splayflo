import { parseDocId } from "./parseDocId";
import type { VersionEntry, VersionSummary, VersionsReply } from "./types";

/** One side of a version as the panel lists it: null when no row holds it; its cards the canvas row's. */
function sideOf(version: VersionSummary, side: "before" | "copy") {
  const held = version.docs.some((doc) =>
    side === "before" ? doc.hasBefore : doc.hasCopy
  );
  if (!held) {
    return null;
  }
  const canvas = version.docs.find(
    (doc) => parseDocId(doc.docId)?.kind === "canvas"
  );
  const cards = side === "before" ? canvas?.beforeCards : canvas?.copyCards;
  return { cards: cards ?? null };
}

function restoredOf(version: VersionSummary): VersionEntry["restored"] {
  const { restoredSide, restoredFromReason, restoredFromDevice } = version;
  return restoredSide === null ||
    restoredFromReason === null ||
    restoredFromDevice === null
    ? null
    : {
        side: restoredSide,
        reason: restoredFromReason,
        device: restoredFromDevice,
      };
}

/** The body of `POST /versions` (versions spec §4) for the core's summaries: the route and the fake sync server both answer through it. */
export function versionsReply(
  summaries: readonly VersionSummary[]
): VersionsReply {
  return {
    versions: summaries.map((version) => ({
      versionId: version.versionId,
      reason: version.reason,
      device: version.device,
      createdAt: version.createdAt,
      before: sideOf(version, "before"),
      copy: sideOf(version, "copy"),
      restored: restoredOf(version),
    })),
  };
}
