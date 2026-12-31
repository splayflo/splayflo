import type {
  InputIntent,
  RoutingOperation,
} from "@splayflo/models/contracts/types";
import type { Replacement, ReplaceRegion } from "@splayflo/uikit";
import type { MediaRef } from "@/assets/types";
import type { GenerationNodeTransport } from "@/nodes/llm/generation/types";
import type { MediaJobAdapter } from "@/nodes/llm/types";
import type { ResolveSourcePayload } from "@/nodes/videoUpscale/types";

export type ReplaceImage = Extract<MediaRef, { kind: "image" }>;
/** Geometry is normalized to the source, independent of preview size. */
export type ReplaceSetup = {
  source: ReplaceImage | null;
  regions: ReplaceRegion[];
  pairs: Replacement[];
};
export type ReplaceNodeState = {
  kind: "replace";
  name: string;
  nameCleared: boolean;
  setup: ReplaceSetup;
  modelRef: string;
  media: ReplaceImage | null;
  resolution?: {
    modelRef: string;
    operationId: string;
    value: string;
    imageResolution?: string;
  } | null;
};
export type ReplaceInput = {
  edgeId: string;
  index: number;
  name: string;
  image: ReplaceImage | null;
  intent: InputIntent;
  role: "sourceImage" | "references" | "excluded";
  issue?: string;
};
export type ReplacePlan = {
  source: ReplaceImage;
  regions: ReplaceRegion[][];
  pairs: Replacement[];
  references: ReplaceImage[];
  referenceIndices: (number | null)[];
};
export type ReplaceOperation = {
  name: string;
  operation: RoutingOperation;
  available: boolean;
};
export type ReplaceNodeConfig = {
  generation?: GenerationNodeTransport;
  inHandle: string;
  outHandle: string;
  adapter: MediaJobAdapter;
  resolveSourcePayload: ResolveSourcePayload;
  findObjects: (
    source: ReplaceImage,
    signal: AbortSignal
  ) => Promise<ReplaceRegion[]>;
  notify: (message: string) => void;
};
