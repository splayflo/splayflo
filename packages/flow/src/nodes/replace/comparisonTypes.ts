import type { ReplaceImage } from "./types";

export type ReplaceComparison = {
  /** Owner and version together; asset identity alone does not identify a run. */
  key: string;
  nodeId: string;
  versionId: string;
  versionNumber: number;
  before: ReplaceImage | null;
  after: ReplaceImage;
};

export type ReplaceComparisonAsset =
  | { status: "available"; src: string }
  | { status: "pending" | "missing"; src?: undefined };

export type ReplaceComparisonAssets = {
  /** The coherent displayed pair, which may precede the requested pair while pending. */
  comparison: ReplaceComparison | null;
  before: ReplaceComparisonAsset;
  after: ReplaceComparisonAsset;
  pending: boolean;
  /** Pass to UIKit ImageComparison. A matching committed presentation releases older URL leases. */
  onPairReady: (key: string) => void;
};
