import type { ModelSummary } from "@splayflo/models";
import type { MESHY_T25_MODEL } from "@splayflo/models/contracts/models/fal/meshyT25";
import type {
  OperationAvailability,
  RoutingOperation,
} from "@splayflo/models/contracts/types";
import type {
  MeshySettingsValues,
  Model3dSettingsValues,
} from "@splayflo/uikit";
import type { MediaRef } from "@/assets/types";
import type { GenerationNodeTransport } from "@/nodes/llm/generation/types";
import type { MediaJobAdapter } from "@/nodes/llm/types";
import type { ResolveSourcePayload } from "@/nodes/videoUpscale/types";

export type Model3dModelRef =
  | "fal:fal-ai/sam-3/3d-objects"
  | "fal:tripo3d/p2/image-to-3d"
  | typeof MESHY_T25_MODEL;

type ModelMediaRef = Extract<MediaRef, { kind: "model" }>;
type ImageMediaRef = Extract<MediaRef, { kind: "image" }>;

export type Model3dInputWire = { source: string; sourceHandle: string | null };

/** The node's own data. */
export type Model3dNodeState = {
  kind: "model3d";
  name: string;
  nameCleared: boolean;
  modelRef: Model3dModelRef;
  /** One object for both models: switching keeps each model's values. */
  settings: Partial<Model3dSettingsValues>;
  meshySettings: Partial<MeshySettingsValues>;
  /** The selected version's model file, projected from the history (local); the Model output. */
  media: ModelMediaRef | null;
};

export type Model3dCostEstimate = {
  kind: "price";
  usd: number;
  /** What the price does not cover. */
  note?: string;
};

/** What the Picture wire carries. */
export type Model3dSource =
  | { kind: "picture"; image: ImageMediaRef }
  | { kind: "empty" }
  | { kind: "collection" }
  | { kind: "multiple" };

/** One model's operation as the catalog serves it. */
export type Model3dOperation = {
  modelRef: Model3dModelRef;
  modelName: string;
  operation: RoutingOperation;
  availability: OperationAvailability;
};

export type Model3dCatalog = readonly ModelSummary[];

export type Model3dNodeConfig = {
  generation?: GenerationNodeTransport;
  inHandle: string;
  outHandle: string;
  adapter: MediaJobAdapter;
  resolveSourcePayload: ResolveSourcePayload;
  notify: (message: string) => void;
};
