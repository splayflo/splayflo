import { decodeGenerationAck } from "./decodeGenerationAck";
import { isWireRecord } from "./isWireRecord";

/** Keep a target protected until its ledger proves the work has settled. */
export function hasGenerationGuard(projection: unknown): boolean {
  if (projection === undefined) {
    return false;
  }
  if (
    !isWireRecord(projection, [
      "schemaVersion",
      "revision",
      "active",
      "finalized",
      "attention",
    ]) ||
    projection.schemaVersion !== 1 ||
    typeof projection.revision !== "number" ||
    !Number.isSafeInteger(projection.revision) ||
    projection.revision < 0 ||
    projection.active !== null ||
    !Array.isArray(projection.attention) ||
    projection.attention.length !== 0
  ) {
    return true;
  }
  const { finalized } = projection;
  if (finalized === null) {
    return false;
  }
  if (
    typeof finalized !== "object" ||
    Array.isArray(finalized) ||
    "status" in finalized ||
    "outcome" in finalized
  ) {
    return true;
  }
  const decoded = decodeGenerationAck({
    ...finalized,
    status: "existing",
    outcome: "recovery" in finalized ? "recovery" : "accepted",
  });
  return (
    decoded?.status !== "existing" ||
    (decoded.outcome !== "accepted" && decoded.outcome !== "recovery") ||
    decoded.progress.phase !== "finalized" ||
    decoded.runs.some(({ notice }) => notice === "open")
  );
}
