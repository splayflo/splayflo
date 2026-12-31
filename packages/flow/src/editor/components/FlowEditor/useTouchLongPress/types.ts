/** A long-press on the empty pane draws a marquee. */
export type LongPressTarget = { kind: "pane" };

export type LongPress = LongPressTarget & {
  pointerId: number;
  /** Where the finger went down, in client coordinates. */
  clientX: number;
  clientY: number;
};
