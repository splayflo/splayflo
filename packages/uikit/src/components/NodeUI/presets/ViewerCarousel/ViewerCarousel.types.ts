export type ViewerCollectionSlide = {
  /** Stable React key — the item's version id. */
  key: string;
  /** Position in the collection, newest first. What `reduce · at N` takes. */
  ordinal: number;
  /** The producing history's version number (`v3` → 3), when it numbers its
   *  versions. What the index labels a slide with. */
  versionNumber?: number;
  /** Version number and timestamp, shown on hover only. */
  hoverTitle: string;
  /** Richer hover text for tiles and tabs. The tab label keeps `hoverTitle`. */
  tooltip?: string;
  /** Element datatype — what ViewerContent renders with. */
  datatype: string;
  /** Payload readiness or the terminal state of a live run. */
  status: "pending" | "ready" | "missing" | "streaming" | "failed" | "aborted";
  /** Resolved payload for the track. Present only when status is "ready". */
  value?: unknown;
  /** Downscaled preview for the strip; falls back to the full asset. */
  thumbSrc?: string;
  /** True until the strip's preview resolver has answered for this key. Kept
   *  separate from `status`, which reports the track's payload — the strip and
   *  the track load on independent channels. */
  thumbPending?: boolean;
  /** Index label for a text version; the tab equivalent of `thumbSrc`. */
  heading?: string;
  /** Position within a generated audio version. Browsing does not write back. */
  takePosition?: number;
  /** True for the source history's currently selected version. */
  isSelectedVersion?: boolean;
};
