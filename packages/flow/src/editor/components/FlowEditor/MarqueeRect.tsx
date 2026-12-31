import type { Rect } from "./useTouchMarquee/types";

/**
 * The rect a touch long-press marquee sweeps. Same paint as React Flow's
 * mouse marquee (`--xy-selection-*` in react-flow.css) and the temporary
 * group it turns into on lift: quiet violet, 1px dotted.
 */
export function MarqueeRect({ rect }: { rect: Rect }) {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
      data-testid="touch-marquee"
    >
      <rect
        className="fill-selection-bg stroke-1 stroke-selection-border [rx:var(--radius-box)] [stroke-dasharray:1_2]"
        height={rect.height}
        width={rect.width}
        x={rect.x}
        y={rect.y}
      />
    </svg>
  );
}
