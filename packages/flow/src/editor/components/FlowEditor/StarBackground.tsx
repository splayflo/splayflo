import type { StarFieldLayer } from "@splayflo/uikit";
import { useStore } from "@xyflow/react";
import * as React from "react";
import { starLayerPan } from "./starLayerPan";
import { starLayerScale } from "./starLayerScale";

export type StarBackgroundProps = {
  /** Parallax layers, far first (uikit `starFieldLayers`). */
  layers: readonly StarFieldLayer[];
};

/**
 * Star texture that pans and zooms with the canvas, in parallax layers.
 *
 * Same shape as React Flow's own `Background`: each layer is a `<pattern>`
 * offset by the viewport translation. Three things make it work:
 *
 * - Pan rate and zoom scale are **separate** per layer (`starLayerPan` vs
 *   `starLayerScale`). Sharing one factor inverts the depth cue below zoom 1
 *   and flattens it at zoom 1 — see `starLayerPan`.
 * - Stars are circles, not a scaled raster, and never render below their
 *   zoom-1 radius — a scaled tile drew a 1px star at 0.1px when zoomed out.
 * - Every layer lives in **one** `<svg>`. Separate SVG elements would cost one
 *   composited full-viewport layer each, which dominates the per-frame cost far
 *   more than the extra circles do.
 *
 * Each layer carries its own `tileSize`, chosen so the on-screen repeat period
 * stays near a viewport width at minimum zoom — a tile that repeats several
 * times across the screen reads as columns, not as sky.
 */
export function StarBackground({ layers }: StarBackgroundProps) {
  const transform = useStore((state) => state.transform);
  const idPrefix = `starfield${React.useId()}`;

  const painted = layers.map((layer, index) => {
    const scale = starLayerScale(transform[2], layer.depth);
    return {
      id: `${idPrefix}-${index}`,
      layer,
      scale,
      size: layer.tileSize * scale,
      // Stars never render below their zoom-1 size, so zooming out dims the
      // sky no further; zooming in grows them with the canvas.
      radiusScale: Math.max(scale, 1),
    };
  });

  return (
    <svg
      className="react-flow__container react-flow__background"
      data-testid="rf__starfield"
    >
      <title>Star field</title>
      <defs>
        {painted.map(({ id, layer, scale, size, radiusScale }) => (
          <pattern
            height={size}
            id={id}
            key={id}
            patternUnits="userSpaceOnUse"
            width={size}
            x={starLayerPan(transform[0], layer.depth) % size}
            y={starLayerPan(transform[1], layer.depth) % size}
          >
            {layer.stars.map((star) => (
              <circle
                cx={star.x * scale}
                cy={star.y * scale}
                fill={star.fill}
                fillOpacity={star.alpha}
                key={`${star.x},${star.y}`}
                r={star.radius * radiusScale}
              />
            ))}
          </pattern>
        ))}
      </defs>
      {painted.map(({ id }) => (
        <rect fill={`url(#${id})`} height="100%" key={id} width="100%" />
      ))}
    </svg>
  );
}
