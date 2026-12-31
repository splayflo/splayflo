import type {
  Evidence,
  HostedModelContract,
  ImageConstraints,
  OperationContract,
  SettingDomain,
} from "@splayflo/models/contracts/types";

const ENDPOINT = "grok-imagine-video-1-5-preview";
const MODEL_REF = `kie:${ENDPOINT}`;
export const KIE_GROK_VIDEO_REVIEWED_ON = "2026-11-27";
export const KIE_GROK_VIDEO_SCHEMA_PATH =
  "Kie Grok Imagine Video 1.5 Preview schema, 2026-11-27";

const SELECTION = {
  outputs: [
    {
      modality: "video",
      defaultOperationId: "video-generation",
      imageOperationId: "video-frames",
      referenceOperationId: "video-references",
    },
  ],
} satisfies HostedModelContract["selectionPolicy"];

const EVIDENCE: readonly Evidence[] = [
  {
    id: "kie-grok-video-openapi",
    kind: "provider-schema",
    sourceUrl: "https://docs.kie.ai/market/grok-imagine/1-5-preview.md",
    observedOn: KIE_GROK_VIDEO_REVIEWED_ON,
    responseSha256:
      "fabcd764e29f047ba1a205de3acfd2fb6a4174b4ae3f5f02ce39f8772c6106a1",
    facts: { capture: KIE_GROK_VIDEO_SCHEMA_PATH },
  },
  {
    id: "kie-grok-video-pricing",
    kind: "provider-docs",
    sourceUrl: "https://kie.ai/grok-imagine-video-1.5",
    observedOn: KIE_GROK_VIDEO_REVIEWED_ON,
    sections: ["Pricing"],
    facts: {
      creditsPerOutputSecond: { "480p": 2.4, "720p": 4.5, "1080p": 8 },
    },
  },
];

const ASPECT_RATIO = {
  type: "string",
  default: { kind: "value", value: "auto" },
  values: ["auto", "1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"],
  allowedOrigins: ["explicit", "operation-default"],
} satisfies SettingDomain;

const IMAGE_LIMITS = {
  provider: {
    maxBytes: { kind: "known", value: 20_000_000 },
    mimeTypes: {
      kind: "known",
      value: ["image/jpeg", "image/png", "image/webp"],
    },
  },
  application: {},
} satisfies ImageConstraints;

const FRAME = {
  datatype: "image",
  shape: "scalar",
  minCount: 0,
  maxCount: { kind: "known", value: 1 },
} satisfies OperationContract["inputs"]["firstFrame"];

type Binding = Extract<
  OperationContract["binding"],
  { codec: "kie-video-json" }
>;
type Routing<T = OperationContract> = T extends OperationContract
  ? T["strategy"]["id"] extends
      | "text-prompt"
      | "boundary-frames"
      | "reference-images"
    ? Pick<T, "strategy" | "inputs">
    : never
  : never;
type Variant = Routing & {
  id: string;
  fingerprint: string;
  roles?: Omit<Binding["roleFields"], "prompt">;
  limits?: Omit<OperationContract["constraints"], "request">;
};

function operation({
  id,
  fingerprint,
  roles,
  limits,
  ...routing
}: Variant): OperationContract {
  const frames = routing.strategy.id === "boundary-frames";
  // Kie ignores aspect_ratio with a single image_urls entry.
  const setsRatio = routing.strategy.id !== "reference-images";
  return {
    ...routing,
    schemaVersion: 1,
    contractId: `${MODEL_REF}#${id}`,
    modelRef: MODEL_REF,
    operationId: id,
    revision: 1,
    fingerprint,
    profileRefs: [],
    selectionPolicy: SELECTION,
    textPolicy: {
      kind: "prompt",
      requirement: frames ? "optional" : "required",
      context: "prepend",
      composerVersion: 1,
      maxLength: 4096,
      blank: "omit",
    },
    constraints: {
      request: {
        scope: "application",
        maxBytes: { kind: "known", value: 41_000_000 },
      },
      ...limits,
    },
    settings: {
      resolution: {
        type: "string",
        default: { kind: "value", value: "480p" },
        values: frames ? ["480p", "720p"] : ["480p", "720p", "1080p"],
        allowedOrigins: ["explicit", "operation-default"],
      },
      duration: {
        type: "integer",
        default: { kind: "value", value: 8 },
        minimum: 1,
        minimumScope: "provider",
        maximum: 15,
        maximumScope: "provider",
        allowedOrigins: ["explicit", "operation-default"],
      },
      ...(setsRatio ? { aspectRatio: ASPECT_RATIO } : {}),
    },
    binding: {
      codec: "kie-video-json",
      version: 1,
      endpointId: ENDPOINT,
      roleFields: { prompt: "prompt", ...roles },
      settingFields: {
        duration: "duration",
        resolution: "resolution",
        ...(setsRatio ? { aspectRatio: "aspect_ratio" } : {}),
      },
      conversions: [],
    },
    routePolicy: { kind: "exact-endpoint", endpointId: ENDPOINT },
    output: { datatype: "video", decoder: { id: "video-url", version: 1 } },
    approval: { state: "candidate", reason: "Kie schema captured for review." },
    evidence: EVIDENCE,
  };
}

export const KIE_GROK_VIDEO_CONTRACT: HostedModelContract = {
  modelRef: MODEL_REF,
  display: { name: "Grok Imagine Video 1.5 Preview", vendor: "spacexai" },
  selectionPolicy: SELECTION,
  operations: [
    operation({
      id: "video-generation",
      fingerprint:
        "sha256:8bbd4d30e82177008ecc7e4b915a745eaa577c334a83f2d55f3d91fd6b43d8cd",
      strategy: { id: "text-prompt", version: 1 },
      inputs: {},
    }),
    operation({
      id: "video-frames",
      fingerprint:
        "sha256:f38a7e467a7ac431b82490f895ede1901a81976f9bec949b0bc24514666ae8a3",
      strategy: { id: "boundary-frames", version: 1 },
      inputs: { firstFrame: FRAME, lastFrame: FRAME },
      roles: { firstFrame: "first_frame_url", lastFrame: "last_frame_url" },
      limits: { firstFrame: IMAGE_LIMITS, lastFrame: IMAGE_LIMITS },
    }),
    operation({
      id: "video-references",
      fingerprint:
        "sha256:951e8b255a120672db103ccbf0603c6d454caa872cd57c0061ca7686981851e6",
      strategy: { id: "reference-images", version: 1 },
      inputs: {
        references: {
          datatype: "image",
          shape: "ordered-array",
          minCount: 1,
          maxCount: { kind: "known", value: 1 },
        },
      },
      roles: { references: "image_urls" },
      limits: { references: IMAGE_LIMITS },
    }),
  ],
};
