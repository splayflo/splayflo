import { useId } from "react";
import {
  getHexagonCentre,
  getHexagonVertices,
  type Point,
  type ShapeGeometry,
} from "../NodeSocket.shapes";

/**
 * The six wedge colours, clockwise from the top-right side. Ordered around the
 * colour wheel so neighbouring sides never collide, and pulled from tokens so
 * the palette lives in `theme.css` rather than here.
 */
const WEDGE_COLOR_VARS = [
  "var(--color-socket-wedge-1)",
  "var(--color-socket-wedge-2)",
  "var(--color-socket-wedge-3)",
  "var(--color-socket-wedge-4)",
  "var(--color-socket-wedge-5)",
  "var(--color-socket-wedge-6)",
] as const;

/** Bearing (degrees, clockwise from straight up) from `centre` to `point`. */
function bearing(centre: Point, point: Point): number {
  const degrees =
    (Math.atan2(point.x - centre.x, centre.y - point.y) * 180) / Math.PI;
  return degrees < 0 ? degrees + 360 : degrees;
}

/**
 * Builds the `conic-gradient` stop list: each wedge colour sits at the
 * bearing of its own side's midpoint (an experiment — quick to try, not tied
 * to the mask geometry), so the sweep blends smoothly from side to side
 * instead of the old hard-edged wedges. The first colour repeats at
 * `firstBearing + 360deg` to close the loop without a seam.
 */
function conicGradient(vertices: readonly Point[], centre: Point): string {
  const bearings = vertices.map((_, index) =>
    bearing(centre, {
      x: (vertices[index].x + vertices[(index + 1) % vertices.length].x) / 2,
      y: (vertices[index].y + vertices[(index + 1) % vertices.length].y) / 2,
    })
  );
  const stops = WEDGE_COLOR_VARS.map(
    (color, index) => `${color} ${bearings[index]}deg`
  );
  stops.push(`${WEDGE_COLOR_VARS[0]} ${bearings[0] + 360}deg`);
  return `conic-gradient(from 0deg, ${stops.join(", ")})`;
}

export interface SocketWedgesProps {
  geometry: ShapeGeometry;
  multi: boolean;
  /** Filled sockets paint the whole body; hollow ones paint only the ring. */
  required: boolean;
  strokeWidth: number;
}

/**
 * Paints the polymorphic hexagon as a smooth conic blend of the six modality
 * colours instead of six flat wedges. A polymorphic input accepts every
 * modality, so the socket carries every modality's colour rather than
 * claiming one.
 *
 * The gradient is drawn oversized (a full-viewport `foreignObject`) and
 * masked back to the shape, which keeps the rounded corners and the multi
 * stretch identical to every other socket.
 *
 * The soft blend is an SVG blur on the `foreignObject`, never a CSS `filter`
 * on the HTML inside it: WebKit (Safari, and every browser on iPad) paints
 * filtered HTML in a `foreignObject` outside the SVG, unscaled by the viewBox
 * and ignoring the mask, so the socket showed as a blurred square. A CSS
 * filter on the `foreignObject` itself WebKit ignores.
 */
export function SocketWedges(props: SocketWedgesProps) {
  const { geometry, multi, required, strokeWidth } = props;
  const maskId = useId();
  const blurId = useId();
  const vertices = getHexagonVertices(multi);
  const centre = getHexagonCentre(multi);

  return (
    <>
      <defs>
        {/* A mask, not a clipPath: `clipPath` resolves its children by fill
            geometry alone, so it cannot express the hollow ring.

            The hollow ring is the stroked outline itself, exactly as every
            other socket draws it — same path, same width, same outward bleed.
            An earlier version knocked a uniformly scaled copy out of the solid
            body instead, which looks right at a glance but is not a constant
            ring: scaling about the centre moves each edge inward in proportion
            to its own distance from that centre, so on a pointy-top hexagon
            the top and bottom tips (10 units out) pulled in far more than the
            vertical sides (8.4 units out) — a ring thick at the ends and thin
            down the sides. Only a stroke offsets every edge by the same
            perpendicular distance. */}
        <mask id={maskId}>
          <g
            className={
              required ? "fill-white stroke-white" : "fill-none stroke-white"
            }
            strokeWidth={strokeWidth}
          >
            {geometry.body}
          </g>
        </mask>
        {/* The deviation of the CSS `blur(1.5px)` this replaces. */}
        <filter id={blurId}>
          <feGaussianBlur stdDeviation={1.5} />
        </filter>
      </defs>
      <foreignObject
        data-slot="node-socket-wedges"
        filter={`url(#${blurId})`}
        height={geometry.height}
        mask={`url(#${maskId})`}
        width={geometry.width}
        x={0}
        y={0}
      >
        <div
          style={{
            background: conicGradient(vertices, centre),
            height: "100%",
            width: "100%",
          }}
        />
      </foreignObject>
    </>
  );
}
