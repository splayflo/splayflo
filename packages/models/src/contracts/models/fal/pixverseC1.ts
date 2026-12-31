import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type {
  CodecBinding,
  HostedModelContract,
  ImageConstraints,
  OperationContract,
  RequiredImageInput,
  SettingDomain,
  TextPolicy,
} from "@splayflo/models/contracts/types";

const ENDPOINT_PREFIX = "fal-ai/pixverse/c1";
const MODEL_REF = `fal:${ENDPOINT_PREFIX}`;
export const PIXVERSE_C1_REVIEWED_ON = "2026-11-22";

const SELECTION = {
  outputs: [
    {
      modality: "video",
      defaultOperationId: "video-generation",
      imageOperationId: "video-frames",
      referenceOperationId: "video-references",
      transitionOperationId: "video-transition",
    },
  ],
} satisfies HostedModelContract["selectionPolicy"];

const PROMPT = {
  kind: "prompt",
  requirement: "required",
  context: "prepend",
  composerVersion: 1,
  maxUtf8Bytes: 2048,
  blank: "omit",
} satisfies TextPolicy;

const FRAME = {
  datatype: "image",
  shape: "scalar",
  minCount: 1,
  maxCount: { kind: "known", value: 1 },
} satisfies RequiredImageInput;

const IMAGE_LIMITS = {
  provider: {},
  application: {
    mimeTypes: {
      kind: "known",
      value: ["image/jpeg", "image/png", "image/webp"],
    },
    maxBytes: { kind: "known", value: MAX_INPUT_IMAGE_BYTES },
  },
} satisfies ImageConstraints;

const SETTINGS = {
  resolution: {
    type: "string",
    default: { kind: "value", value: "720p" },
    values: ["360p", "540p", "720p", "1080p"],
    allowedOrigins: ["explicit", "operation-default"],
  },
  duration: {
    type: "integer",
    default: { kind: "value", value: 5 },
    minimum: 1,
    minimumScope: "provider",
    maximum: 15,
    maximumScope: "provider",
    allowedOrigins: ["explicit", "operation-default"],
  },
  generateAudio: {
    type: "boolean",
    default: { kind: "value", value: false },
    allowedOrigins: ["explicit", "operation-default"],
  },
  seed: {
    type: "integer",
    default: { kind: "provider-default" },
    minimum: 0,
    minimumScope: "application",
    allowedOrigins: ["explicit", "generated"],
  },
} satisfies Record<string, SettingDomain>;

const ASPECT_RATIO = {
  type: "string",
  default: { kind: "value", value: "16:9" },
  values: ["16:9", "4:3", "1:1", "3:4", "9:16", "2:3", "3:2", "21:9"],
  allowedOrigins: ["explicit", "operation-default"],
} satisfies SettingDomain;

const USD_PER_OUTPUT_SECOND = {
  "360p": { withoutAudio: 0.03, withAudio: 0.04 },
  "540p": { withoutAudio: 0.04, withAudio: 0.05 },
  "720p": { withoutAudio: 0.05, withAudio: 0.065 },
  "1080p": { withoutAudio: 0.095, withAudio: 0.12 },
};

type FalBinding = Extract<CodecBinding, { codec: "fal-json" }>;
type Routing<T = OperationContract> = T extends OperationContract
  ? T["strategy"]["id"] extends
      | "text-prompt"
      | "boundary-frames"
      | "reference-images"
    ? Pick<T, "strategy" | "inputs">
    : never
  : never;
type Variant = Routing & {
  slug:
    | "text-to-video"
    | "image-to-video"
    | "reference-to-video"
    | "transition";
  operationId: string;
  fingerprint: string;
  responseSha256: string;
  roleFields?: FalBinding["roleFields"];
  imageLimits?: Pick<
    OperationContract["constraints"],
    "firstFrame" | "lastFrame" | "references"
  >;
};

function operation({
  slug,
  operationId,
  fingerprint,
  responseSha256,
  roleFields,
  imageLimits,
  ...routing
}: Variant): OperationContract {
  const endpointId = `${ENDPOINT_PREFIX}/${slug}`;
  // Image-to-video takes its framing from the input and has no aspect_ratio field.
  const hasAspectRatio = slug !== "image-to-video";
  return {
    ...routing,
    schemaVersion: 1,
    contractId: `${MODEL_REF}#${operationId}`,
    modelRef: MODEL_REF,
    operationId,
    revision: 1,
    fingerprint,
    profileRefs: [],
    selectionPolicy: SELECTION,
    textPolicy: PROMPT,
    constraints: {
      request: {
        scope: "application",
        maxBytes: { kind: "known", value: MAX_IMAGE_REQUEST_BYTES },
      },
      seed: {
        providerRange: { kind: "unknown" },
        applicationMinimum: { kind: "known", value: 0 },
      },
      ...imageLimits,
    },
    settings: {
      ...SETTINGS,
      ...(hasAspectRatio ? { aspectRatio: ASPECT_RATIO } : {}),
    },
    binding: {
      codec: "fal-json",
      version: 1,
      endpointId,
      roleFields: { prompt: "prompt", ...roleFields },
      settingFields: {
        resolution: "resolution",
        duration: "duration",
        generateAudio: "generate_audio_switch",
        seed: "seed",
        ...(hasAspectRatio ? { aspectRatio: "aspect_ratio" } : {}),
      },
      durationFormat: "integer",
      ...(slug === "reference-to-video" ? { referenceFormat: "named" } : {}),
      conversions: [],
    },
    routePolicy: { kind: "exact-endpoint", endpointId },
    output: { datatype: "video", decoder: { id: "video-url", version: 1 } },
    approval: {
      state: "candidate",
      reason: "Activation is granted by REVIEWED_CONTRACTS.",
    },
    evidence: [
      {
        id: "fal-openapi",
        kind: "provider-schema",
        sourceUrl: `https://api.fal.ai/v1/models?endpoint_id=${endpointId}&expand=openapi-3.0`,
        observedOn: PIXVERSE_C1_REVIEWED_ON,
        responseSha256,
        facts: {
          capture: `PixVerse C1 schema, ${slug}, ${PIXVERSE_C1_REVIEWED_ON}`,
          promptLimitUtf8Bytes: 2048,
          ...(slug === "reference-to-video"
            ? {
                referenceTypes: ["subject", "background"],
                defaultReferenceType: "subject",
              }
            : {}),
        },
      },
      {
        id: "fal-pricing",
        kind: "provider-docs",
        sourceUrl: `https://fal.ai/models/${endpointId}`,
        observedOn: PIXVERSE_C1_REVIEWED_ON,
        sections: ["Billing per generated second"],
        facts: { usdPerOutputSecond: USD_PER_OUTPUT_SECOND },
      },
    ],
  };
}

export const PIXVERSE_C1_CONTRACT: HostedModelContract = {
  modelRef: MODEL_REF,
  display: { name: "PixVerse C1", vendor: "pixverse" },
  selectionPolicy: SELECTION,
  operations: [
    operation({
      slug: "text-to-video",
      operationId: "video-generation",
      fingerprint:
        "sha256:1a48d8155fe722884295756b02b5da45c0c567f0ec327959ffe5e5fd071414fa",
      responseSha256:
        "9736da3e8c32307f9b160e0b091cd59e6d04b48e9ec01708a7e91fbecb52eff0",
      strategy: { id: "text-prompt", version: 1 },
      inputs: {},
    }),
    operation({
      slug: "image-to-video",
      operationId: "video-frames",
      fingerprint:
        "sha256:b431f4aae754979918d0aed72934b2247d2a11086b9289a3b5cd33da62d72315",
      responseSha256:
        "6b7c6be25e4fa81edb4c5e2ce2298603494155f6df9a2edb0c589ed074db19a0",
      strategy: { id: "boundary-frames", version: 1 },
      inputs: { firstFrame: FRAME },
      roleFields: { firstFrame: "image_url" },
      imageLimits: { firstFrame: IMAGE_LIMITS },
    }),
    operation({
      slug: "reference-to-video",
      operationId: "video-references",
      fingerprint:
        "sha256:dba63f3b4a34610890c7c468171e2c6cc0793c126ef0cdc4da594d294a030782",
      responseSha256:
        "c0ed30bdd22a2684b6e5be123fd0b882ed33b93d5e9f4e140c0c1072a3a940a4",
      strategy: { id: "reference-images", version: 1 },
      inputs: {
        references: {
          datatype: "image",
          shape: "ordered-array",
          minCount: 1,
          maxCount: { kind: "known", value: 7 },
        },
      },
      roleFields: { references: "image_references" },
      imageLimits: { references: IMAGE_LIMITS },
    }),
    operation({
      slug: "transition",
      operationId: "video-transition",
      fingerprint:
        "sha256:465e5af154a5ed0606107f12aa6d49f4b2b7b6140c3b99f94ec57ea754c10484",
      responseSha256:
        "95d5a6b88bc7ea4087a8300b49192b5f8bafded1768179c566b93b82b883880c",
      strategy: { id: "boundary-frames", version: 1 },
      inputs: { firstFrame: FRAME, lastFrame: FRAME },
      roleFields: { firstFrame: "first_image_url", lastFrame: "end_image_url" },
      imageLimits: { firstFrame: IMAGE_LIMITS, lastFrame: IMAGE_LIMITS },
    }),
  ],
};
