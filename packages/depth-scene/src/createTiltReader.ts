import { createOneEuroFilter } from "./createOneEuroFilter";
import { rotationMatrix } from "./rotationMatrix";
import { screenTurn } from "./screenTurn";
import { turnSince } from "./turnSince";
import type { DepthFeel, Matrix3, Turn } from "./types";

/** Reads orientation angles as a filtered turn since the first reading; a new screen angle starts over. */
export function createTiltReader(feel: DepthFeel): {
  read(
    alpha: number | null,
    beta: number | null,
    gamma: number | null,
    timeMs: number,
    screenAngleDeg: number
  ): Turn;
  reset(): void;
} {
  const filterH = createOneEuroFilter(feel.filter);
  const filterV = createOneEuroFilter(feel.filter);
  let startPose: Matrix3 | null = null;
  let startAngle: number | null = null;
  return {
    reset() {
      startPose = null;
      startAngle = null;
      filterH.reset();
      filterV.reset();
    },
    read(alpha, beta, gamma, timeMs, screenAngleDeg) {
      const pose = rotationMatrix(alpha, beta, gamma);
      if (startPose === null || startAngle !== screenAngleDeg) {
        startPose = pose;
        startAngle = screenAngleDeg;
        filterH.reset();
        filterV.reset();
      }
      const turn = screenTurn(turnSince(startPose, pose), screenAngleDeg);
      return {
        h: filterH.filter(turn.h, timeMs),
        v: filterV.filter(turn.v, timeMs),
      };
    },
  };
}
