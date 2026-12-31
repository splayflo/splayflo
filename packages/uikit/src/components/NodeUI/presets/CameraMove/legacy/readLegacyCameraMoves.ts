import { isRecord } from "@/components/Compositor/utils/isRecord";
import { areLegacyMovesValid } from "./areLegacyMovesValid";
import { LEGACY_MAX_TARGET_LENGTH } from "./constants";
import type {
  LegacyCameraMove,
  LegacyCameraMoves,
} from "./LegacyCameraMove.types";
import { readLegacyMove } from "./readLegacyMove";

/** A stored version 1 `camera`, or `undefined` when version 1 would not have written it. */
export function readLegacyCameraMoves(
  camera: unknown
): LegacyCameraMoves | undefined {
  if (
    !isRecord(camera) ||
    camera.version !== 1 ||
    typeof camera.target !== "string" ||
    camera.target.length > LEGACY_MAX_TARGET_LENGTH ||
    !Array.isArray(camera.moves)
  ) {
    return;
  }
  const stored: readonly unknown[] = camera.moves;
  const moves: LegacyCameraMove[] = [];
  for (const value of stored) {
    const move = readLegacyMove(value);
    if (move === undefined) {
      return;
    }
    moves.push(move);
  }
  return areLegacyMovesValid(moves)
    ? { version: 1, moves, target: camera.target }
    : undefined;
}
