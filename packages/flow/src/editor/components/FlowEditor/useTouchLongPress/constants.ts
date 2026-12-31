/** How long a finger must rest before a press becomes a long-press. iOS
    `UILongPressGestureRecognizer.minimumPressDuration` defaults to 0.5 s. */
export const LONG_PRESS_MS = 500;

/** How far the finger may drift while it rests. iOS
    `UILongPressGestureRecognizer.allowableMovement` defaults to 10 points;
    past that the press is a pan. */
export const LONG_PRESS_SLOP_PX = 10;
