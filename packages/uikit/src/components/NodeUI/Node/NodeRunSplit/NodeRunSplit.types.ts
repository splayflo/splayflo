export type NodeRunSplitProps = {
  /** Main-half label. The count is shown by the stepper, never in here. */
  label: string;
  disabled: boolean;
  disabledReason?: string | undefined;
  onRun: () => void;
  count: number;
  onCountChange: (next: number) => void;
  /** Inclusive bounds. The arm pointing past one of them disables itself. */
  min: number;
  max: number;
  /** Tooltip on the value, e.g. a fixed-seed caveat. Omitted when absent. */
  countHint?: string;
  /**
   * Batch progress, e.g. "2/5". While set, the run label and stepper slide out
   * to the left and this slides in from the right, inside the same box — the
   * control keeps its position and width for the whole batch.
   */
  progressLabel?: string;
  /**
   * Halts the batch. Rendered as the incoming panel's right half — nothing
   * outside the control appears or moves, and the count cannot change mid-batch
   * anyway.
   */
  onStop?: () => void;
  /** Accessible name for the stop half. */
  stopLabel?: string;
  className?: string;
};
