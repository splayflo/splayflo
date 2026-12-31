import type { Point } from "./useEdgeSlice/types";

/** Dashed cut line drawn while an Alt+drag slice gesture is active. */
export function SliceLine({ points }: { points: Point[] }) {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full text-destructive"
    >
      <polyline
        className="fill-none stroke-[1.5] stroke-current [stroke-dasharray:6_4]"
        points={points.map((point) => `${point.x},${point.y}`).join(" ")}
      />
    </svg>
  );
}
