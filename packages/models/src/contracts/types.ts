import type { CameraTrajectoryLimits } from "@splayflo/models/types";

export type OperationModality = "text" | "image" | "video" | "audio" | "model";
export type ImageRole =
  | "sourceImage"
  | "references"
  | "firstFrame"
  | "lastFrame"
  | "messageImages"
  | "keyframes";
export type VideoRole = "sourceVideo" | "referenceVideos";
export type InputRole =
  | ImageRole
  | VideoRole
  | "cameraPath"
  | "prompt"
  | "context";
export type Scalar = string | number | boolean;
export type JsonValue =
  | null
  | Scalar
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };
export type Limit<T> =
  | { kind: "known"; value: T }
  | { kind: "unknown" }
  | { kind: "not-applicable" };
export type ContractRef = {
  contractId: string;
  revision: number;
  fingerprint: string;
};
export type ProfileRef = { id: string; revision: number };
export type SelectionPolicy = {
  outputs: readonly {
    modality: OperationModality;
    defaultOperationId: string;
    imageOperationId?: string;
    cameraOperationId?: string;
    keyframesOperationId?: string;
    referenceOperationId?: string;
    transitionOperationId?: string;
  }[];
};
/** How a model keeps a repeated prompt prefix: by itself, or where the encoder marks it. */
export type ConversationCaching =
  | { kind: "implicit" }
  | { kind: "explicit"; ttl: "1h" };
/** A messages operation that takes a whole conversation, turn by turn. */
export type ConversationPolicy = { version: 1; caching: ConversationCaching };
export type TextPolicy =
  | { kind: "none" }
  | {
      kind: "messages";
      userText: "required" | "optional";
      context: "system-message" | "reject";
      conversation?: ConversationPolicy;
    }
  | {
      kind: "prompt";
      requirement: "required" | "optional";
      context: "prepend" | "reject";
      composerVersion: 1;
      /** Maximum characters in the fully composed provider prompt. */
      maxLength?: number;
      /** Maximum UTF-8 bytes in the fully composed provider prompt. */
      maxUtf8Bytes?: number;
      blank: "omit" | "empty-string";
    };
export type ImageInput = {
  datatype: "image";
  shape: "scalar" | "ordered-array";
  minCount: number;
  maxCount: Limit<number>;
  hostMaxCount?: Limit<number>;
};
export type ScalarImageInput = ImageInput & {
  shape: "scalar";
  maxCount: { kind: "known"; value: 1 };
};
export type RequiredImageInput = ScalarImageInput & { minCount: 1 };
export type ArrayImageInput = ImageInput & { shape: "ordered-array" };
export type CameraInput = {
  datatype: "cameraPath";
  shape: "scalar";
  minCount: 1;
  maxCount: { kind: "known"; value: 1 };
};
/** A source clip for editing or interpolation. */
export type VideoInput = {
  datatype: "video";
  shape: "scalar";
  minCount: 1;
  maxCount: { kind: "known"; value: 1 };
};
export type ReferenceVideoInput = {
  datatype: "video";
  shape: "ordered-array";
  minCount: 0;
  maxCount: { kind: "known"; value: number };
};
export type ResolvedSetting = {
  key: string;
  value: Scalar;
  origin: "explicit" | "operation-default" | "generated";
};
export type SettingDomain = {
  type: "integer" | "number" | "string" | "boolean";
  minimum?: number;
  maximum?: number;
  minimumScope?: "provider" | "host" | "application";
  maximumScope?: "provider" | "host" | "application";
  /** Maximum Unicode code points in a string setting. */
  maximumLength?: number;
  values?: readonly Scalar[];
  default: { kind: "provider-default" } | { kind: "value"; value: Scalar };
  allowedOrigins: readonly ResolvedSetting["origin"][];
};
export type ImageConstraintScope = {
  /** Output duration cap, in seconds, while this image role is assigned. */
  maxOutputDurationSeconds?: Limit<number>;
  mimeTypes?: Limit<readonly string[]>;
  maxBytes?: Limit<number>;
  /** Maximum decoded width × height for each assigned image. */
  maxPixels?: Limit<number>;
  rawDimensions?: Limit<{
    minWidth?: number;
    maxWidth?: number;
    minHeight?: number;
    maxHeight?: number;
  }>;
  alpha?: "allowed" | "forbidden" | "unknown";
};
export type ImageConstraints = {
  provider: ImageConstraintScope;
  host?: ImageConstraintScope;
  application: ImageConstraintScope;
};
/** File limits are checked on each included clip. */
export type VideoConstraintScope = {
  /** Each resolution's shorter edge in pixels must exceed the source's shorter edge. */
  higherResolutionTargets?: Readonly<Record<string, number>>;
  maxDurationMs?: Limit<number>;
  mimeTypes?: Limit<readonly string[]>;
  maxBytes?: Limit<number>;
};
export type VideoConstraints = {
  provider: VideoConstraintScope;
  host?: VideoConstraintScope;
  application: VideoConstraintScope;
};
export type OperationConstraints = Partial<
  Record<ImageRole, ImageConstraints>
> & {
  sourceVideo?: VideoConstraints;
  referenceVideos?: VideoConstraints;
  cameraPath?: CameraTrajectoryLimits & {
    durationsSeconds: Limit<readonly number[]>;
  };
  request: { scope: "application"; maxBytes: Limit<number> };
  seed?: {
    providerRange: Limit<{ min?: number; max?: number }>;
    applicationMinimum: Limit<number>;
  };
};
export type Conversion = {
  id: "webp-to-png";
  version: 1;
  roles: readonly ImageRole[];
};
export type KieImageBinding = {
  codec: "kie-image-json";
  version: 1;
  endpointId:
    | "nano-banana-2-1"
    | "minimax-h3/text-to-image"
    | "minimax-h3/image-edit";
  roleFields: { prompt: "prompt"; references?: "image_input" | "image_urls" };
  settingFields: Readonly<Record<string, string>>;
  conversions: readonly [];
  jpegValue: "jpg" | "jpeg";
};
export type KieSunoAudioBinding = {
  codec: "kie-suno-audio-json";
  version: 1;
  endpointId: "ai-music-api/generate" | "ai-music-api/sounds";
  engine: "V6";
  roleFields: { prompt: "style" | "prompt" };
  settingFields: Readonly<Record<string, string>>;
  conversions: readonly [];
};
export type CodecBinding =
  | KieImageBinding
  | KieSunoAudioBinding
  | {
      codec: "kie-video-json";
      version: 1;
      endpointId: "grok-imagine-video-1-5-preview";
      roleFields: {
        prompt: "prompt";
        references?: "image_urls";
        firstFrame?: "first_frame_url";
        lastFrame?: "last_frame_url";
      };
      settingFields: Readonly<Record<string, string>>;
      conversions: readonly [];
    }
  | {
      codec: "fal-json";
      version: number;
      endpointId: string;
      roleFields: Partial<Record<InputRole, string>>;
      settingFields: Readonly<Record<string, string>>;
      conversions: readonly Conversion[];
      durationFormat?: "integer" | "string" | "seconds";
      outputCountField?: "num_images";
      referenceFormat?: "named";
      guidanceFields?: { points: "point_prompts"; boxes: "box_prompts" };
    }
  | {
      codec: "openrouter-image-json";
      version: number;
      apiPath: "/api/v1/images";
      settingFields: Readonly<Record<string, string>>;
      conversions: readonly Conversion[];
    }
  | {
      codec: "ai-sdk-messages" | "ai-sdk-image" | "ai-sdk-video";
      version: number;
      settingFields: Readonly<Record<string, string>>;
      conversions: readonly Conversion[];
    };
export type RoutePolicy =
  | { kind: "exact-endpoint"; endpointId: string }
  | { kind: "pinned"; provider: string }
  | {
      kind: "reviewed-set";
      providers: readonly string[];
      fallbackOrder: readonly string[];
    }
  | { kind: "host-managed-core" };
/** Reads a 3D model file out of a provider's answer, by dotted paths. */
export type ModelFileDecoder = {
  id: "model-file";
  version: 1;
  /** Dotted paths into the provider's answer, read in order. */
  paths: readonly string[];
  /** Read instead of `paths` when the job's settings hold `equals` at `setting`. */
  override?: {
    setting: string;
    equals: boolean | number | string;
    paths: readonly string[];
  };
  /** A path whose missing or empty value means nothing was found. */
  noMatchPath?: string;
};
export type OutputContract =
  | {
      datatype: "audio";
      decoder: { id: "kie-suno-tracks"; version: 1 };
      semantic?: never;
      encoding?: never;
    }
  | {
      datatype: "image";
      decoder: { id: "kie-image-url"; version: 1 };
      semantic?: never;
      encoding?: never;
    }
  | {
      datatype: OperationModality;
      decoder:
        | {
            id:
              | "single-image-url"
              | "mask-candidates"
              | "sdk-text"
              | "openrouter-image-base64"
              | "audio-url"
              | "video-url"
              | "sdk-image";
            version: number;
            field?: string;
          }
        | ModelFileDecoder;
      semantic?: "depth-visualization";
      encoding?: "marigold-spectral";
    };
export type Approval =
  | {
      state: "candidate" | "needs-review" | "retired";
      reason: string;
      reviewedOn?: string;
    }
  | { state: "approved"; reviewedOn: string; reason?: string };
export type Evidence =
  | {
      id: string;
      kind: "provider-schema";
      sourceUrl: string;
      observedOn: string;
      responseSha256: string;
      facts: JsonValue;
    }
  | {
      id: string;
      kind: "provider-docs";
      sourceUrl: string;
      observedOn: string;
      sections: readonly string[];
      facts?: JsonValue;
    }
  | {
      id: string;
      kind: "application-source";
      paths: readonly string[];
      facts: JsonValue;
    };
type InputsFor<T> = T &
  Partial<
    Record<Exclude<ImageRole | VideoRole | "cameraPath", keyof T>, never>
  >;
type PromptPolicy = Extract<TextPolicy, { kind: "prompt" }>;
type OperationMetadata = ContractRef & {
  schemaVersion: 1;
  modelRef: string;
  operationId: string;
  profileRefs: readonly ProfileRef[];
  selectionPolicy: SelectionPolicy;
  constraints: OperationConstraints;
  settings: Readonly<Record<string, SettingDomain>>;
  binding: CodecBinding;
  routePolicy: RoutePolicy;
  output: OutputContract;
  approval: Approval;
  evidence: readonly Evidence[];
};
export type OperationContract = OperationMetadata &
  (
    | {
        strategy: { id: "message-content"; version: number };
        inputs: InputsFor<{ messageImages?: ArrayImageInput }>;
        textPolicy: Extract<TextPolicy, { kind: "messages" }>;
      }
    | {
        strategy: { id: "text-prompt"; version: number };
        inputs: InputsFor<Record<string, never>>;
        textPolicy: PromptPolicy;
      }
    | {
        strategy: { id: "reference-images"; version: number };
        inputs: InputsFor<{ references: ArrayImageInput }>;
        textPolicy: PromptPolicy;
      }
    | {
        strategy: { id: "reference-video"; version: number };
        inputs: InputsFor<{
          references: ArrayImageInput;
          referenceVideos: ReferenceVideoInput;
        }>;
        textPolicy: PromptPolicy;
      }
    | {
        strategy: { id: "boundary-frames"; version: number };
        inputs: InputsFor<{
          firstFrame?: ScalarImageInput;
          lastFrame?: ScalarImageInput;
        }>;
        textPolicy: PromptPolicy;
      }
    | {
        strategy: { id: "camera-motion"; version: number };
        inputs: InputsFor<{
          firstFrame: RequiredImageInput;
          cameraPath: CameraInput;
        }>;
        textPolicy: PromptPolicy;
      }
    | {
        strategy: { id: "keyframes"; version: number };
        inputs: InputsFor<{ keyframes: ArrayImageInput }>;
        textPolicy: PromptPolicy;
      }
    | {
        strategy: { id: "single-image"; version: number };
        inputs: InputsFor<{ sourceImage: RequiredImageInput }>;
        textPolicy: Extract<TextPolicy, { kind: "none" | "prompt" }>;
      }
    | {
        strategy: { id: "single-video"; version: number };
        inputs: InputsFor<{ sourceVideo: VideoInput }>;
        textPolicy: Extract<TextPolicy, { kind: "none" | "prompt" }>;
      }
  );
export type RoutingIssue = {
  code:
    | "model_unapproved"
    | "operation_unapproved"
    | "intent_unsupported"
    | "input_missing"
    | "input_empty"
    | "role_unsupported"
    | "role_conflict"
    | "too_many_inputs"
    | "media_invalid"
    | "setting_unsupported"
    | "setting_invalid"
    | "text_unsupported"
    | "source_pending"
    | "contract_changed"
    | "legacy_input_unrepresentable";
  inputKeys: readonly string[];
  message: string;
};
export type InputAssignment = {
  /** Unique serialized value key, derived from connectionKey:itemIndex by Flow. */
  inputKey: string;
  valueKey: string;
  connectionKey: string;
  role: InputRole;
  /** A keyframe's moment, a share of the clip from 0 to 1: the wire's saved time or one worked out. Set only on a `keyframes` assignment. */
  time?: number;
};
/** A wire with a known destination while its upstream value is still pending. */
export type PendingInputRole = Pick<InputAssignment, "connectionKey" | "role">;
export type InputPlan =
  | {
      state: "ready";
      modelRef: string;
      operationId: string;
      contract: ContractRef;
      assignments: readonly InputAssignment[];
      pendingRoles?: readonly PendingInputRole[];
      settings: readonly ResolvedSetting[];
      warnings: readonly RoutingIssue[];
    }
  | {
      state: "pending" | "blocked";
      modelRef?: string;
      operationId?: string;
      contract?: ContractRef;
      assignments: readonly InputAssignment[];
      pendingRoles?: readonly PendingInputRole[];
      issues: readonly RoutingIssue[];
      warnings: readonly RoutingIssue[];
    };

export type HostedModelContract = {
  modelRef: string;
  display: { name: string; vendor?: string };
  /** The canvas node kind that runs this model, when it has a node of its own. */
  node?: string;
  selectionPolicy: SelectionPolicy;
  operations: readonly OperationContract[];
};
export type ContractRegistry = RoutingRegistry & {
  lookup(
    modelRef: string,
    operationId: string
  ): Readonly<OperationContract> | undefined;
};

export type InputIntent =
  | { kind: "automatic" }
  | { kind: "excluded" }
  | { kind: "explicit"; role: InputRole };
export type InventoryValue = {
  valueKey: string;
  datatype: "text" | "image" | "video" | "audio" | "cameraPath";
  text?: string;
  cameraPath?: {
    durationSeconds: number;
    keyframes: readonly import("@splayflo/models/types").CameraKeyframe[];
  };
  imageFacts?: {
    mime: string;
    bytes: number;
    width?: number;
    height?: number;
    alpha?: boolean;
  };
  videoFacts?: {
    durationMs?: number;
    width?: number;
    height?: number;
    mime: string;
    bytes: number;
  };
};
export type InventoryConnection = {
  /** A row/connection key. Flow derives each serialized value key as inputKey:itemIndex. */
  inputKey: string;
  intent: InputIntent;
  datatype: "text" | "image" | "video" | "audio" | "cameraPath";
  shape: "scalar" | "collection";
  materialization: "pending" | "resolved";
  values: readonly InventoryValue[];
  /** A keyframe's moment, a share of the clip from 0 to 1: the wire's saved time or one worked out. */
  time?: number;
};
export type RoutingRequest = {
  /** Exact compiled prompt when replaying a manifest with its original text groups. */
  composedPrompt?: string;
  modelRef: string;
  outputModality: OperationModality;
  connections: readonly InventoryConnection[];
  user: string;
  context: string;
  settings: readonly ResolvedSetting[];
};
type RoutingView<T extends OperationContract> = T extends OperationContract
  ? Pick<
      T,
      | "modelRef"
      | "operationId"
      | "selectionPolicy"
      | "strategy"
      | "inputs"
      | "textPolicy"
      | "constraints"
      | "settings"
      | "output"
    > & { contract: ContractRef }
  : never;
export type RoutingOperation = RoutingView<OperationContract>;
export type RoutingModel = {
  modelRef: string;
  selectionPolicy: SelectionPolicy;
  operations: readonly RoutingOperation[];
};
export type OperationAvailability =
  | { state: "available" }
  | {
      state: "unavailable";
      reason: "host-unconfigured" | "person-denied" | "route-unavailable";
    };
/**
 * Identity and access facts for one approved operation. Semantics live in the
 * sibling `RoutingOperation`; approval state is never availability.
 */
export type OperationSummary = {
  operationId: string;
  contract: ContractRef;
  outputModality: OperationModality;
  recommended: boolean;
  availability: OperationAvailability;
  /** Operator selections, independent of host and person availability. Absent offline. */
  museActions?: {
    nameText?: boolean;
    nameImage?: boolean;
    findObjects?: boolean;
    replace?: "default" | "eligible";
  };
};
export type RoutingRegistry = {
  lookupApprovedModel(modelRef: string): Readonly<RoutingModel> | undefined;
};

export type ContractProfile = {
  inputRoles: readonly (ImageRole | "cameraPath")[];
  selectionIntent: "image" | "camera";
  id: "reference-images" | "boundary-frames" | "camera-motion";
  revision: 1;
  strategy: Extract<
    OperationContract["strategy"],
    { id: "reference-images" | "boundary-frames" | "camera-motion" }
  >;
  textPolicy: Extract<TextPolicy, { kind: "prompt" }>;
};
export type ContractProfileSource = {
  profileId: ContractProfile["id"];
  profileRevision: number;
  modelOverrides: Omit<
    OperationContract,
    "strategy" | "textPolicy" | "profileRefs"
  >;
};
