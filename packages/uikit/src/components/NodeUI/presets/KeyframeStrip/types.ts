/** A picture at its moment in the clip. */
export type KeyframeStripItem = {
  /** The wire's id. */
  id: string;
  /** The wire's number on the Inputs rows, shown while it has no picture. */
  rank: number;
  label: string;
  /** A share of the clip, 0 to 1. */
  time: number;
  /** A small picture; absent while its source has not run. */
  src?: string;
};
