import type { MediaRef } from "@/assets/types";
import type { MediaJobAdapter } from "@/nodes/llm/types";
import type { ResolveSourcePayload } from "@/nodes/videoUpscale/types";

export type ImageUpscaleSettings = {
  upscaleFactor?: number;
  noiseScale?: number;
  outputFormat?: "webp" | "png" | "jpg" | "jpeg";
  resolution?: "2K" | "4K";
  seed?: number;
};
export type ImageUpscaleNodeState = {
  kind: "imageUpscale";
  name: string;
  nameCleared: boolean;
  modelRef: string;
  settings: ImageUpscaleSettings;
  runCount: number;
  media: MediaRef | null;
};
export type ImageUpscaleNodeConfig = {
  adapter: MediaJobAdapter;
  resolveSourcePayload: ResolveSourcePayload;
  notify: (message: string) => void;
};
