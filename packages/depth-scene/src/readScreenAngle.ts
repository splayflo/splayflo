type ScreenAngleSource = {
  /** The legacy rotation, in degrees; absent from newer browsers and from the DOM types. */
  orientation?: unknown;
  screen: { orientation?: { angle: number } };
};

/** The screen's rotation in degrees: `window.orientation` where it is a number, else `screen.orientation.angle`. */
export function readScreenAngle(win: ScreenAngleSource): number {
  if (typeof win.orientation === "number") {
    return win.orientation;
  }
  return win.screen.orientation?.angle ?? 0;
}
