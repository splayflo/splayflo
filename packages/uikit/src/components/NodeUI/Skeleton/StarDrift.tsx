import { motion } from "motion/react";
import { useId } from "react";
import type { StarFieldLayer } from "@/components/NodeUI/CanvasTheme";
import { cn } from "@/utils/cn";
import { STAR_DRIFT_TILE_PX } from "./constants";

type StarDriftProps = {
  layers: readonly StarFieldLayer[];
  /** Nearest layer's speed in px/s; 0 holds the sky still. */
  drift: number;
  className?: string;
};

/**
 * Layers of the canvas star field drifting sideways, each at its `depth`
 * times `drift`, as the canvas sky moves when panned. Fills its box.
 */
export function StarDrift({ layers, drift, className }: StarDriftProps) {
  const idPrefix = `star-drift${useId()}`;
  const tile = STAR_DRIFT_TILE_PX;

  return (
    <svg
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 size-full [clip-path:inset(0_round_var(--radius-md))]",
        drift === 0 && "opacity-50",
        className
      )}
    >
      <defs>
        {layers.map((layer, index) => {
          const scale = tile / layer.tileSize;
          return (
            <pattern
              height={tile}
              id={`${idPrefix}-${index}`}
              key={layer.depth}
              patternUnits="userSpaceOnUse"
              width={tile}
            >
              {layer.stars.map((star) => (
                <circle
                  cx={star.x * scale}
                  cy={star.y * scale}
                  fill={star.fill}
                  fillOpacity={star.alpha}
                  key={`${star.x},${star.y}`}
                  r={star.radius}
                />
              ))}
            </pattern>
          );
        })}
      </defs>
      {layers.map((layer, index) => {
        const speed = drift * layer.depth;
        return (
          <motion.g
            animate={{ x: speed > 0 ? [0, -tile] : 0 }}
            key={layer.depth}
            transition={
              speed > 0
                ? {
                    duration: tile / speed,
                    ease: "linear",
                    repeat: Number.POSITIVE_INFINITY,
                  }
                : { duration: 0 }
            }
          >
            <rect
              fill={`url(#${idPrefix}-${index})`}
              height="100%"
              width={tile * 3}
            />
          </motion.g>
        );
      })}
    </svg>
  );
}
