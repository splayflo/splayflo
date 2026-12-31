import { useId } from "react";
import { cn } from "@/utils/cn";
import { SPLAYFLO_MARK_PATH, SPLAYFLO_MARK_VIEWBOX } from "./constants";

export type CanvasMarkBlob = {
  className: string;
  opacity: number;
  r: number;
};

export type CanvasMarkProps = {
  className?: string;
  groundClassName?: string;
  /** Story-only: the shipped mark is plain glass and draws none. */
  blobs?: readonly CanvasMarkBlob[];
  /** Story-only. Socket rainbow passes 40. */
  blurStdDeviation?: number;
};

const DEFAULT_GROUND_CLASS =
  "fill-[color-mix(in_oklab,var(--accent,var(--color-primary))_26%,transparent)]";

/**
 * The glimmer along the glyph's top-left edges, fading out by the middle.
 * On a dark canvas it is white and the far end darkens a little; on a light
 * canvas a white edge vanishes, so it is a darker shade of the accent there.
 */
const GLIMMER_DEEP =
  "[stop-color:color-mix(in_oklab,var(--accent,var(--color-primary))_62%,black)]";
export const GLIMMER_STOPS = [
  {
    offset: 0,
    className: `${GLIMMER_DEEP} [stop-opacity:0.5] dark:[stop-color:white] dark:[stop-opacity:0.55]`,
  },
  {
    offset: 0.55,
    className: `${GLIMMER_DEEP} [stop-opacity:0.04] dark:[stop-color:white] dark:[stop-opacity:0.08]`,
  },
  {
    offset: 1,
    className: `${GLIMMER_DEEP} [stop-opacity:0] dark:[stop-color:black] dark:[stop-opacity:0.15]`,
  },
] satisfies readonly { offset: number; className: string }[];

/** Stroke width in the glyph's user units; the clip keeps its inner half, under 1 px at 42 px tall. */
export const GLIMMER_WIDTH = 18;

const NO_BLOBS: readonly CanvasMarkBlob[] = [];

const DEFAULT_BLUR_STD_DEVIATION = 64;

/** --shadow-glass's geometry, in CSS pixels. Keep in step with the token. */
export const SHADOW_OFFSET_Y = 4;
export const SHADOW_BLUR = 12;

/**
 * The SplayFlo mark, top-left of the canvas.
 *
 * Tinted frost: the scheme accent at 26% over a pane that blurs the stage
 * behind the glyph, with a glimmer along the top-left edges that fades out
 * by the middle (`GLIMMER_STOPS`): white on dark canvases; on light ones a
 * darker shade of the accent, plus faint light from the top. The fill
 * follows the canvas color scheme. Keeping it still avoids repeated layout
 * work on large canvases.
 *
 * Frosted for real: an HTML layer under the glyph carries
 * `backdrop-blur-[6px] backdrop-saturate-[1.4]`, clipped to the mark. The shadow is `--shadow-glass`, the one elevation shadow every overlay
 * on the stage casts, cast here from an opaque copy of the glyph that the
 * filter then subtracts from its own output — see the layer comment below for
 * why the artwork cannot cast it.
 *
 * `groundClassName` / `blobs` / `blurStdDeviation` exist so Storybook can
 * hang fill recipes next to each other. Production leaves them unset.
 */
export function CanvasMark({
  className,
  groundClassName = DEFAULT_GROUND_CLASS,
  blobs = NO_BLOBS,
  blurStdDeviation = DEFAULT_BLUR_STD_DEVIATION,
}: CanvasMarkProps) {
  const instanceId = useId();
  const clipId = `canvas-mark-clip-${instanceId}`;
  const blurId = `canvas-mark-blur-${instanceId}`;
  const backdropClipId = `canvas-mark-backdrop-clip-${instanceId}`;
  const shadowFilterId = `canvas-mark-shadow-${instanceId}`;
  const glimmerId = `canvas-mark-glimmer-${instanceId}`;
  const lightId = `canvas-mark-light-${instanceId}`;

  return (
    <div
      className={cn(
        "absolute top-[20px] left-[20px] z-[11] aspect-[349.49/535.07] h-[42px]",
        className
      )}
    >
      {/* The shadow. `drop-shadow` paints behind its source and multiplies by
          the source's alpha, and the mark is glass — so shading the artwork
          directly both weakens the shadow and shows most of it THROUGH the
          glyph, which reads as gray dirt in the glass. Instead an opaque copy
          of the glyph casts it, and the filter subtracts that copy from its
          own shadow: same alpha on both sides of the subtraction, so no
          antialiased seam is left along the edge. */}
      <div
        className="absolute inset-0"
        style={{ filter: `url(#${shadowFilterId})` }}
      >
        <div
          className="absolute inset-0 bg-black"
          style={{ clipPath: `url(#${backdropClipId})` }}
        />
      </div>
      {/* The frosted pane. It has to be an HTML element outside the SVG:
          `backdrop-filter` samples what is painted behind, and SVG has no
          equivalent — while an element under the mark's `filter` would sample
          the filter's own input, which is empty. The clip comes through
          `style` because the id is per-instance, so Tailwind cannot emit the
          rule at build time. */}
      <div
        className="absolute inset-0 backdrop-blur-[6px] backdrop-saturate-[1.4]"
        style={{ clipPath: `url(#${backdropClipId})` }}
      />
      <svg
        aria-label="SplayFlo"
        className="absolute inset-0 h-full w-full"
        role="img"
        viewBox={`0 0 ${SPLAYFLO_MARK_VIEWBOX.width} ${SPLAYFLO_MARK_VIEWBOX.height}`}
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          {/* Same glyph, normalized to the element box so HTML can clip to it. */}
          <clipPath clipPathUnits="objectBoundingBox" id={backdropClipId}>
            <path
              d={SPLAYFLO_MARK_PATH}
              transform={`scale(${1 / SPLAYFLO_MARK_VIEWBOX.width} ${1 / SPLAYFLO_MARK_VIEWBOX.height})`}
            />
          </clipPath>
          {/* The canvas elevation shadow, rebuilt as a filter so the last
              step can cut the caster back out. On an HTML element the
              primitives run in CSS pixels, so these are --shadow-glass's own
              4px offset and 12px blur (stdDeviation is half the CSS blur
              radius). */}
          <filter
            height="300%"
            id={shadowFilterId}
            width="300%"
            x="-100%"
            y="-100%"
          >
            <feOffset dy={SHADOW_OFFSET_Y} in="SourceAlpha" result="offset" />
            <feGaussianBlur
              in="offset"
              result="blurred"
              stdDeviation={SHADOW_BLUR / 2}
            />
            <feFlood
              className="[flood-color:var(--glass-shadow)]"
              result="tint"
            />
            <feComposite
              in="tint"
              in2="blurred"
              operator="in"
              result="shadow"
            />
            {/* Everything of the shadow that does not lie under the glyph. */}
            <feComposite in="shadow" in2="SourceGraphic" operator="out" />
          </filter>
          <clipPath id={clipId}>
            <path d={SPLAYFLO_MARK_PATH} />
          </clipPath>
          {/* The blur is in user units, not pixels, so it scales with the mark.
            The filter region has to grow well past the blobs or each one
            clips against its own filter box where it reaches out of the glyph. */}
          <filter height="220%" id={blurId} width="220%" x="-60%" y="-60%">
            <feGaussianBlur stdDeviation={blurStdDeviation} />
          </filter>
          <linearGradient id={glimmerId} x1="0" x2="1" y1="0" y2="1">
            {GLIMMER_STOPS.map((stop) => (
              <stop
                className={stop.className}
                key={stop.offset}
                offset={stop.offset}
              />
            ))}
          </linearGradient>
          <linearGradient id={lightId} x1="0" x2="0" y1="0" y2="1">
            <stop offset={0} stopColor="white" stopOpacity={0.18} />
            <stop offset={0.5} stopColor="white" stopOpacity={0} />
          </linearGradient>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          <rect
            className={groundClassName}
            height={SPLAYFLO_MARK_VIEWBOX.height}
            width={SPLAYFLO_MARK_VIEWBOX.width}
            x={0}
            y={0}
          />
          {/* Faint light from the top, light canvases only. */}
          <rect
            className="dark:hidden"
            data-slot="canvas-mark-top-light"
            fill={`url(#${lightId})`}
            height={SPLAYFLO_MARK_VIEWBOX.height}
            width={SPLAYFLO_MARK_VIEWBOX.width}
            x={0}
            y={0}
          />
          <path
            d={SPLAYFLO_MARK_PATH}
            data-slot="canvas-mark-glimmer"
            fill="none"
            stroke={`url(#${glimmerId})`}
            strokeWidth={GLIMMER_WIDTH}
          />
          {/* Story recipes only: their blobs sit at the origin and are moved
            by keyframes, so the animation reads as translate() in user units. */}
          {blobs.length > 0 && (
            <g filter={`url(#${blurId})`}>
              {blobs.map((blob) => (
                <circle
                  className={blob.className}
                  key={blob.className}
                  opacity={blob.opacity}
                  r={blob.r}
                />
              ))}
            </g>
          )}
        </g>
      </svg>
    </div>
  );
}
