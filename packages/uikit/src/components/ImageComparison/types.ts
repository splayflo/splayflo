export type ImageComparisonSide = "before" | "after";

export type ImageComparisonImage = {
  name: string;
  width: number;
  height: number;
} & (
  | { status: "available"; src: string }
  | { status: "pending" | "missing"; src?: undefined }
);

/** Viewing state only: no history selection, graph mutation, media fit, or output callbacks. */
export type ImageComparisonProps = {
  pairKey: string;
  before: ImageComparisonImage | null;
  after: ImageComparisonImage;
  afterLabel: string;
  selectedSide: ImageComparisonSide;
  onSideChange: (side: ImageComparisonSide) => void;
  /** Presentation acknowledgment only; lets an asset owner release the previous pair's leases. */
  onPairReady?: (key: string) => void;
  /** The host may retain a completed pair while its requested replacement loads. */
  pending?: boolean;
  className?: string;
  /** Fit the After-based frame inside a host with a bounded height. */
  fit?: boolean;
};
