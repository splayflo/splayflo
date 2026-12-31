import { AnimatePresence } from "motion/react";
import { ExpandBlock } from "@/components/ExpandBlock";
import { cn } from "@/utils/cn";

export type NodeRunGaugeProps = {
  /** How full the run is, in the same unit as `max`. */
  value: number;
  max: number;
  /** The size against its limit, e.g. `9.4 of 15 MB`. */
  sizeText: string;
  /** The count against its limit, e.g. `7 of 10 pictures`. */
  countText: string;
  /** What is not counted yet, e.g. `1 still to come`. */
  pendingText?: string;
  /** Past a limit: the bar and its text turn red. */
  over: boolean;
  /** Why the run is off, shown on its own line while `over`. */
  reason?: string;
};

/**
 * How full a run is before it is sent: a bar of its size against the
 * operation's limit, with the numbers under it. Neutral while under every
 * limit; red, with the reason, once one is passed. The fill moves on the
 * `progress` pattern and its color on `feedback`; the reason line comes and
 * goes on `expand`, clipping only while it moves.
 */
export function NodeRunGauge({
  value,
  max,
  sizeText,
  countText,
  pendingText,
  over,
  reason,
}: NodeRunGaugeProps) {
  return (
    <div className="flex flex-col" data-slot="node-run-gauge-root">
      <progress
        aria-label="Run size"
        className={cn(
          "block h-1 w-full appearance-none rounded-full border-none bg-glass-inset-bg",
          "[&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-glass-inset-bg",
          "[&::-moz-progress-bar]:rounded-full [&::-webkit-progress-value]:rounded-full",
          // The fill's width moves on `progress`, its color on `feedback`.
          "[&::-webkit-progress-value]:[transition:width_var(--motion-progress)_var(--ease-move),background-color_var(--motion-feedback)_var(--ease-move)]",
          "[&::-moz-progress-bar]:[transition:width_var(--motion-progress)_var(--ease-move),background-color_var(--motion-feedback)_var(--ease-move)]",
          over
            ? "[&::-moz-progress-bar]:bg-badge-danger-border [&::-webkit-progress-value]:bg-badge-danger-border"
            : "[&::-moz-progress-bar]:bg-foreground/50 [&::-webkit-progress-value]:bg-foreground/50"
        )}
        data-over={over ? "" : undefined}
        data-slot="node-run-gauge"
        max={max}
        value={Math.min(value, max)}
      />
      <p
        className={cn(
          "pt-1.5 text-meta transition-colors",
          over ? "text-destructive" : "text-muted-foreground"
        )}
        data-slot="node-run-gauge-meta"
      >
        {[sizeText, countText, pendingText]
          .filter((text) => text !== undefined && text !== "")
          .join(" · ")}
      </p>
      <AnimatePresence initial={false}>
        {over && reason ? (
          <ExpandBlock key="reason">
            <p
              className="pt-0.5 text-destructive text-meta"
              data-slot="node-run-gauge-reason"
            >
              {reason}
            </p>
          </ExpandBlock>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
