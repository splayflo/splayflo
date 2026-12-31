import { useReducedMotion } from "motion/react";
import {
  STARFIELD_PARAMS,
  starFieldLayers,
} from "@/components/NodeUI/CanvasTheme";
import { cn } from "@/utils/cn";
import { SKELETON_STAR_DRIFT_PX_PER_S } from "./constants";
import type { SkeletonPace } from "./Skeleton.types";
import { StarDrift } from "./StarDrift";

// The canvas sky, same seeds and ink, so the box reads as a window onto it.
const LIGHT_STARS = starFieldLayers(STARFIELD_PARAMS.light);
const DARK_STARS = starFieldLayers(STARFIELD_PARAMS.dark);

/**
 * A placeholder that shows work is going on: soft color drifting under the
 * canvas star field. It fills the box its caller gives it, rounded like the
 * media it stands in for, and holds still under reduced motion. Decorative:
 * the caller says what is happening. `still` stops and fades both layers.
 */
export function Skeleton({
  pace = "busy",
  className,
}: {
  pace?: SkeletonPace;
  className?: string;
}) {
  const reducedMotion = useReducedMotion();
  const drift = reducedMotion ? 0 : SKELETON_STAR_DRIFT_PX_PER_S[pace];

  return (
    <div
      aria-hidden="true"
      className={cn(
        // Layers that move past the edge are cut by the clip, not by
        // overflow on the box.
        "relative rounded-media bg-glass-inset-bg [clip-path:inset(0_round_var(--radius-media))]",
        className
      )}
      data-pace={pace}
      data-slot="skeleton"
    >
      <div
        className={cn(
          "absolute -inset-1/2 bg-[radial-gradient(circle_at_35%_40%,var(--color-primary),transparent_30%),radial-gradient(circle_at_65%_60%,var(--color-socket-diamond-vector),transparent_30%)] blur-2xl",
          pace === "still"
            ? "opacity-10"
            : "animate-skeleton-aurora opacity-25 motion-reduce:animate-none"
        )}
        data-slot="skeleton-aurora"
      />
      <StarDrift className="dark:hidden" drift={drift} layers={LIGHT_STARS} />
      <StarDrift
        className="hidden dark:block"
        drift={drift}
        layers={DARK_STARS}
      />
    </div>
  );
}
