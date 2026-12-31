import { motion } from "motion/react";
import * as React from "react";
import type { ReorderMotion } from "./ReorderList";

export type ReorderRankProps = {
  /** The number on the badge: the row's rank, or any number that follows its place. */
  rank: number;
  transition: ReorderMotion;
};

/** The strip is two digits tall, so one digit is half of it. */
const DIGIT_STEP = "-50%";
const STRIP_TOP = "0%";

/**
 * The numbered badge on a row of a `ReorderList`. The digits read like an odometer,
 * ascending downward: a rank that rises rolls the strip up and the larger
 * number arrives from below, a rank that falls rolls it down and the smaller
 * number arrives over the top. Two rows trading places therefore roll in
 * opposite directions, which is what reads as the swap.
 *
 * The strip holds both digits and moves once, rather than an old digit leaving
 * while a new one enters. `AnimatePresence` cannot do this here: a reorder
 * makes React move one of the two rows' `li` in the DOM, and the moved row lost
 * its exiting digit every time, so that badge showed a half roll — the new
 * number sliding in over nothing.
 */
export function ReorderRank({ rank, transition }: ReorderRankProps) {
  // The roll in flight. Derived during render so the digit and the row it sits
  // on change in the same commit; `from` is null whenever nothing is rolling.
  const [roll, setRoll] = React.useState<{ rank: number; from: number | null }>(
    { rank, from: null }
  );
  if (roll.rank !== rank) {
    setRoll({ rank, from: roll.rank });
  }

  const rising = roll.from !== null && roll.rank > roll.from;
  // The strip reads in the direction it travels: the digit on show sits where
  // the strip starts, and the one arriving sits where it ends.
  const digits = roll.from === null ? [roll.rank] : [roll.from, roll.rank];
  if (!rising) {
    digits.reverse();
  }
  const from = rising ? STRIP_TOP : DIGIT_STEP;
  const to = rising ? DIGIT_STEP : STRIP_TOP;

  return (
    <span
      // The badge is a fixed 16px decoration, not a layout container: clipping
      // here is the digit window the roll needs, and the badge cannot grow, so
      // it has nothing to hide.
      className="relative grid size-4 shrink-0 place-items-center overflow-hidden rounded-full border border-glass-inset-border bg-glass-inset-bg text-[0.625rem] tabular-nums"
      data-slot="reorder-rank"
    >
      <motion.span
        animate={{ y: roll.from === null ? STRIP_TOP : to }}
        className="absolute inset-x-0 top-0 grid h-[200%] grid-rows-2"
        initial={{ y: roll.from === null ? STRIP_TOP : from }}
        // A fresh strip per roll, so the animation always starts from the digit
        // on show instead of from wherever the last one was interrupted.
        key={`${roll.from}-${roll.rank}`}
        onAnimationComplete={() =>
          setRoll((current) =>
            current.rank === rank ? { rank, from: null } : current
          )
        }
        transition={transition}
      >
        {digits.map((digit) => (
          <span className="grid place-items-center" key={digit}>
            {digit}
          </span>
        ))}
      </motion.span>
    </span>
  );
}
