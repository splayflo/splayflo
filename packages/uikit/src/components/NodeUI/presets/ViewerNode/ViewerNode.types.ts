import type * as React from "react";

export type ViewerMediaRef =
  | {
      kind: "image";
      src: string;
      /** The file's type, e.g. "image/png": a download's extension when `name` has none and `src` is no data URL. */
      mime?: string;
      name?: string;
      width?: number;
      height?: number;
      size?: number;
    }
  | {
      kind: "audio";
      src: string;
      mime?: string;
      name?: string;
      durationMs?: number;
      size?: number;
    }
  | {
      kind: "video";
      src: string;
      poster?: string;
      mime?: string;
      name?: string;
      width?: number;
      height?: number;
      durationMs?: number;
      size?: number;
    };

export type ViewerRendererProps = {
  /** Upstream payload. Renderers narrow it themselves and must not throw on unexpected shapes. */
  value: unknown;
};

/** A datatype-keyed content renderer for the ViewerNode preset. */
export type ViewerRenderer = {
  /** Connection datatype this renderer handles, e.g. "markdown", "json", "text". */
  datatype: string;
  Component: React.ComponentType<ViewerRendererProps>;
  /**
   * How a collection of this datatype renders its index. Defaults to "tabs", so
   * a datatype that produces no thumbnail degrades to readable headings rather
   * than blank tiles.
   */
  indexLayout?: "strip" | "tabs";
  /**
   * How wide the payload wants to be. Defaults to "measure": prose caps at a
   * readable line length. "fill" takes the whole pane — media, which has its
   * own intrinsic size.
   */
  fit?: "measure" | "fill";
};

export type ViewerNodeSize = {
  width: number;
  height: number;
};
