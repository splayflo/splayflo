import { AnimatePresence, motion } from "motion/react";
import * as React from "react";
import { Minus, Plus, Square } from "@/icons";
import { MOTION_SPRING } from "@/motion";
import { cn } from "@/utils/cn";
import { Button } from "../../../Button";
import type { NodeRunSplitProps } from "./NodeRunSplit.types";
import { stepRunCount } from "./stepRunCount";

/**
 * The stepper's inner block: 22px, being the 28px control less 3px of ground
 * on each side. The value field and the arm column both take this height, so
 * their edges line up by construction rather than by eye.
 */
const INNER_H_CLASS = "h-[22px]";

/**
 * One arm. Height is half the inner block less the 2px gap (10 + 2 + 10 = 22).
 * `variant="plain"` is what makes the disabled state safe here: the arm paints
 * no fill of its own, so Button's `disabled:opacity-50` fades a glyph rather
 * than turning a filled cell translucent and opening a hole in the control.
 * Border removed so the 10px box is all glyph.
 *
 * The resulting target is 16×10 — smaller than a comfortable one, and the
 * accepted cost of this shape. The value beside it makes a mis-step visible
 * immediately, and the two arms are adjacent, so correcting costs one click.
 */
const ARM_CLASS = "h-2.5 w-full rounded-[3px] border-0 p-0";

/**
 * Fused Run button + count stepper. The two are one control, but only Run is
 * solid: the stepper switches to field colours — inset ground, bordered value,
 * muted glyphs — so it reads as a field seated in the button rather than a
 * button nested inside a button.
 *
 * The arms are separated by a gap, never a rule. A 1px rule cannot straddle the
 * centre of an even-height box, so any divider here would sit visibly off
 * centre; spacing them instead removes the problem rather than hiding it.
 *
 * While a batch runs, the label and stepper slide out to the left and the
 * progress count slides in from the right. The idle content stays in normal
 * flow the whole time so it keeps defining the control's width — the box never
 * resizes or moves, only its contents change.
 */
export const NodeRunSplit = React.forwardRef<HTMLDivElement, NodeRunSplitProps>(
  function NodeRunSplit(
    {
      label,
      disabled,
      disabledReason,
      onRun,
      count,
      onCountChange,
      min,
      max,
      countHint,
      progressLabel,
      onStop,
      stopLabel = "Stop",
      className,
    },
    ref
  ) {
    const isBatching = progressLabel !== undefined;
    const increment = stepRunCount(count, 1, min, max);
    const decrement = stepRunCount(count, -1, min, max);

    return (
      <div
        // Clips the sliding halves at the control's own edge. Radius matches the
        // button so the mask is invisible; this is a control, not a layout box.
        className={cn(
          "relative inline-flex items-stretch overflow-hidden rounded-field",
          className
        )}
        data-slot="node-run-split"
        ref={ref}
      >
        <motion.div
          animate={{ x: isBatching ? "-100%" : "0%" }}
          className="flex items-stretch"
          initial={false}
          transition={MOTION_SPRING.settle}
        >
          <Button
            aria-description={disabledReason}
            aria-hidden={isBatching}
            className="rounded-none"
            disabled={disabled}
            onClick={onRun}
            size="xs"
            tabIndex={isBatching ? -1 : undefined}
          >
            {label}
          </Button>

          <div
            aria-hidden={isBatching}
            // VersionPicker's recipe, because it is the control sitting at the
            // other end of this same footer and its boundary is never in doubt:
            // `glass-border-strong` (0.5 alpha) rather than `glass-inset-border`
            // (0.25), over `glass-bg` rather than `glass-inset-bg`. The inset
            // pair reads as barely-there on a card that is itself glass — the
            // edge does the work here, not fill contrast.
            //
            // 1px border + 2px padding puts the inner block 3px from the
            // control's edge on every side, so the 22px value and arm column are
            // centred by construction. The gap matches the padding.
            className="flex items-center gap-0.5 rounded-r-field border border-glass-border-strong bg-glass-bg p-0.5"
            data-slot="node-run-split-stepper"
          >
            <span
              // A field, so it owns only its edge and no fill of its own.
              // Radius is the control's less the 3px inset, so its corners are
              // concentric with the box around it.
              className={cn(
                "flex min-w-[22px] items-center justify-center rounded-[calc(var(--radius-field)-3px)] border border-input px-1 font-medium font-mono text-foreground text-xs tabular-nums",
                INNER_H_CLASS,
                disabled && "opacity-50"
              )}
              data-slot="node-run-split-count"
              {...(countHint === undefined ? {} : { title: countHint })}
            >
              {count}
            </span>

            <span className={cn("flex w-4 flex-col gap-0.5", INNER_H_CLASS)}>
              <Button
                aria-label="More runs"
                className={ARM_CLASS}
                disabled={disabled || increment === null}
                onClick={() => {
                  if (increment !== null) {
                    onCountChange(increment);
                  }
                }}
                size="xs"
                tabIndex={isBatching ? -1 : undefined}
                title="More runs"
                variant="plain"
              >
                <Plus aria-hidden className="size-2" strokeWidth={3} />
              </Button>
              <Button
                aria-label="Fewer runs"
                className={ARM_CLASS}
                disabled={disabled || decrement === null}
                onClick={() => {
                  if (decrement !== null) {
                    onCountChange(decrement);
                  }
                }}
                size="xs"
                tabIndex={isBatching ? -1 : undefined}
                title="Fewer runs"
                variant="plain"
              >
                <Minus aria-hidden className="size-2" strokeWidth={3} />
              </Button>
            </span>
          </div>
        </motion.div>

        <AnimatePresence initial={false}>
          {isBatching ? (
            <motion.div
              animate={{ x: "0%" }}
              className="absolute inset-0 flex items-stretch"
              data-slot="node-run-split-progress"
              exit={{ x: "100%" }}
              initial={{ x: "100%" }}
              transition={MOTION_SPRING.settle}
            >
              <span
                aria-live="polite"
                className="flex flex-1 items-center justify-center bg-primary font-medium font-mono text-primary-foreground text-xs tabular-nums"
              >
                {progressLabel}
              </span>
              {onStop ? (
                <button
                  aria-label={stopLabel}
                  // red-11 (L 0.557), not red-9 (L 0.626): the run half is
                  // iris-9 at L 0.540, and a lighter red at equal chroma
                  // advances and unbalances the pair. Matching luminance keeps
                  // the two halves reading as one control.
                  // The seam is an inset shadow, not a border — a border sits
                  // inside the box and pushed the glyph 1px off centre.
                  className="flex items-center justify-center bg-[var(--red-11)] px-[0.5625rem] text-destructive-foreground shadow-[inset_1px_0_0_0_rgba(0,0,0,0.15)] transition-colors hover:bg-[var(--red-12)]"
                  onClick={onStop}
                  type="button"
                >
                  {/* Same 16px glyph box the arm column occupies, so the two
                      states end at the same right edge. */}
                  <span className="flex size-4 items-center justify-center">
                    <Square aria-hidden className="size-3 fill-current" />
                  </span>
                </button>
              ) : null}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    );
  }
);

NodeRunSplit.displayName = "NodeRunSplit";
