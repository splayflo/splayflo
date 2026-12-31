/** The largest output a model takes for a reference, where it says so. */
export type FrameFit = { maxWidth?: number; maxHeight?: number };

/**
 * What an app hands the LLM node so it can offer the Labeled switch: the
 * drawing, the fit check, the label comparison and the prompt's wording.
 * An app that passes none gets no switch.
 */
export type LabeledReferencesConfig = {
  /**
   * Frames a picture with its name, within the model's size cap when `fit`
   * names one; refuses a name that does not fit.
   */
  frame: (
    picture: Blob,
    name: string,
    fit?: FrameFit
  ) => Promise<
    { blob: Blob; width: number; height: number } | { refused: "too-long" }
  >;
  /** Whether a name fits on a picture of this size, framed within `fit`. */
  fits: (
    name: string,
    picture: { width: number; height: number },
    fit?: FrameFit
  ) => boolean;
  /** The text drawn on a label; two names with the same key collide. */
  labelKey: (name: string) => string;
  /** A name as the prompt's sentences spell it. */
  displayName: (name: string) => string;
  /** The sentences that open a labeled run's prompt, from the names in send order. */
  sentences: (names: readonly string[]) => string;
};
