import { isRecord } from "@/components/Compositor/utils/isRecord";
import { pickOption } from "../utils/pickOption";
import {
  LEGACY_MOVE_DIRECTIONS,
  LEGACY_MOVE_SIZES,
  LEGACY_MOVE_SPEEDS,
  LEGACY_ROLL_SIZES,
  LEGACY_SHAKE_STRENGTHS,
} from "./constants";
import type { LegacyCameraMove } from "./LegacyCameraMove.types";

/** One stored version 1 move, or `undefined` when any field is not one that move took. */
export function readLegacyMove(value: unknown): LegacyCameraMove | undefined {
  if (!isRecord(value)) {
    return;
  }
  const size = pickOption(LEGACY_MOVE_SIZES, value.size);
  const speed = pickOption(LEGACY_MOVE_SPEEDS, value.speed);
  switch (value.type) {
    case "pan": {
      const direction = pickOption(LEGACY_MOVE_DIRECTIONS.pan, value.direction);
      return direction && size && speed
        ? { type: "pan", direction, size, speed }
        : undefined;
    }
    case "tilt": {
      const direction = pickOption(
        LEGACY_MOVE_DIRECTIONS.tilt,
        value.direction
      );
      return direction && size && speed
        ? { type: "tilt", direction, size, speed }
        : undefined;
    }
    case "zoom": {
      const direction = pickOption(
        LEGACY_MOVE_DIRECTIONS.zoom,
        value.direction
      );
      return direction && size && speed
        ? { type: "zoom", direction, size, speed }
        : undefined;
    }
    case "roll": {
      const direction = pickOption(
        LEGACY_MOVE_DIRECTIONS.roll,
        value.direction
      );
      const rollSize = pickOption(LEGACY_ROLL_SIZES, value.size);
      return direction && rollSize && speed
        ? { type: "roll", direction, size: rollSize, speed }
        : undefined;
    }
    case "shake": {
      const strength = pickOption(LEGACY_SHAKE_STRENGTHS, value.strength);
      return strength ? { type: "shake", strength } : undefined;
    }
    case "static":
      return { type: "static" };
    default:
      return;
  }
}
