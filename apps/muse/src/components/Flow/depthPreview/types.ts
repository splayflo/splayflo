import type { DepthPreviewNodeProps } from "@splayflo/uikit";

export type DepthPreviewSettings = Pick<
  DepthPreviewNodeProps,
  "convention" | "strength" | "speed" | "playing" | "motion"
>;
