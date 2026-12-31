import { LEGACY_MAX_MOVES } from "./constants";
import type { LegacyCameraMove } from "./LegacyCameraMove.types";

/** Version 1's rules: one to three moves, each once, never Pan with Tilt, Static alone, Shake last. */
export function areLegacyMovesValid(
  moves: readonly LegacyCameraMove[]
): boolean {
  if (moves.length < 1 || moves.length > LEGACY_MAX_MOVES) {
    return false;
  }
  const types = moves.map((move) => move.type);
  if (new Set(types).size !== types.length) {
    return false;
  }
  if (types.includes("pan") && types.includes("tilt")) {
    return false;
  }
  if (types.includes("static") && types.length > 1) {
    return false;
  }
  const shakeAt = types.indexOf("shake");
  return shakeAt === -1 || shakeAt === types.length - 1;
}
