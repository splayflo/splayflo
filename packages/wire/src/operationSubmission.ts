export type ContractRef = {
  contractId: string;
  revision: number;
  fingerprint: string;
};
export type ResolvedSetting = {
  key: string;
  value: string | number | boolean;
  origin: "explicit" | "operation-default" | "generated";
};
export type SubmissionInput =
  | {
      kind: "image";
      inputKey: string;
      role:
        | "references"
        | "sourceImage"
        | "firstFrame"
        | "lastFrame"
        | "messageImages";
      fileIndex: number;
    }
  | {
      kind: "image";
      inputKey: string;
      role: "keyframes";
      fileIndex: number;
      /** The picture's moment, a share of the clip from 0 to 1. */
      time: number;
    }
  | {
      kind: "video";
      inputKey: string;
      role: "sourceVideo" | "referenceVideos";
      fileIndex: number;
    }
  | {
      kind: "text";
      inputKey: string;
      role: "prompt" | "context";
      origin: "user" | "context" | "input";
      text: string;
      group?: { key: string; rank: number; label: string };
    }
  | {
      kind: "cameraPath";
      inputKey: string;
      role: "cameraPath";
      durationSeconds: number;
      keyframes: readonly {
        time: number;
        azimuth: number;
        elevation: number;
        distance: number;
      }[];
    };
/** One piece of a user turn: its text, or one of the manifest's image inputs by key. */
export type ConversationPart =
  | { kind: "text"; text: string }
  | { kind: "image"; inputKey: string };
/** A turn as the chat stored it. A stopped reply may be empty. */
export type ConversationTurn =
  | { role: "user"; parts: readonly ConversationPart[] }
  | { role: "assistant"; text: string };
/** A whole conversation, in order; the last user turn is the message being sent. */
export type SubmissionConversation = {
  /** The chat node's id; the host's session header carries it. */
  sessionId: string;
  turns: readonly ConversationTurn[];
};
/** The `model-file` decoder as the wire carries it; `ModelFileDecoder` in `@splayflo/models` is its twin. */
export type ModelFileDecoderWire = {
  id: "model-file";
  version: 1;
  paths: readonly string[];
  override?: {
    setting: string;
    equals: boolean | number | string;
    paths: readonly string[];
  };
  noMatchPath?: string;
};
/** Source-pixel guidance, bound to the submitted Source image and request digest. */
export type SegmentationGuidance = {
  points: readonly { x: number; y: number; label: 0 | 1; objectId: number }[];
  boxes: readonly {
    xMin: number;
    yMin: number;
    xMax: number;
    yMax: number;
    objectId: number;
  }[];
};
export type SubmissionManifest = {
  /** Narrows the admitted operation for built-in Muse helpers. Grants no new access. */
  action?: "findObjects" | "replace";
  version: 2;
  modelRef: string;
  operationId: string;
  outputModality: "text" | "image" | "video" | "audio" | "model";
  contract: ContractRef;
  mock: boolean;
  inputs: readonly SubmissionInput[];
  settings: readonly ResolvedSetting[];
  conversation?: SubmissionConversation;
  segmentationGuidance?: SegmentationGuidance;
};
type AcceptedOutput =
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
      datatype: "text" | "image" | "video" | "audio" | "model";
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
        | ModelFileDecoderWire;
      semantic?: "depth-visualization";
      encoding?: "marigold-spectral";
    };

export type AcceptedProvenance = {
  version: 1;
  contract: ContractRef;
  modelRef: string;
  operationId: string;
  routePolicy:
    | { kind: "exact-endpoint"; endpointId: string }
    | { kind: "pinned"; provider: string }
    | {
        kind: "reviewed-set";
        providers: readonly string[];
        fallbackOrder: readonly string[];
      }
    | { kind: "host-managed-core" };
  resolvedRoute?: string;
  output: AcceptedOutput;
  inputs: readonly {
    inputKey: string;
    role: SubmissionInput["role"];
    sha256?: string;
  }[];
  settings: readonly ResolvedSetting[];
  media: readonly {
    sha256: string;
    mime: string;
    bytes: number;
    width: number;
    height: number;
    alpha?: boolean;
    conversions: readonly { id: "webp-to-png"; version: 1 }[];
  }[];
  requestDigest: string;
  segmentationGuidance?: SegmentationGuidance;
};
