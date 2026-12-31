import { MAX_INPUT_IMAGE_BYTES } from "@splayflo/models/contracts/imageInputLimits";
import type {
  CodecBinding,
  HostedModelContract,
  ImageConstraints,
  JsonValue,
  OperationContract,
  ScalarImageInput,
  SettingDomain,
  TextPolicy,
  VideoConstraints,
  VideoInput,
} from "@splayflo/models/contracts/types";

const PROMPT = {
  kind: "prompt",
  requirement: "required",
  context: "prepend",
  composerVersion: 1,
  maxLength: 20_000,
  blank: "omit",
} satisfies TextPolicy;
const RESOLUTION = {
  type: "string",
  default: { kind: "value", value: "720p" },
  values: ["360p", "720p", "1080p", "4k"],
  allowedOrigins: ["explicit", "operation-default"],
} satisfies SettingDomain;
const DURATION = {
  type: "integer",
  default: { kind: "value", value: 8 },
  minimum: 3,
  minimumScope: "provider",
  maximum: 15,
  maximumScope: "provider",
  allowedOrigins: ["explicit", "operation-default"],
} satisfies SettingDomain;
const GENERATION_SETTINGS = {
  resolution: RESOLUTION,
  aspectRatio: {
    type: "string",
    default: { kind: "value", value: "16:9" },
    values: ["16:9", "9:16"],
    allowedOrigins: ["explicit", "operation-default"],
  },
  duration: DURATION,
} satisfies Record<string, SettingDomain>;
const GENERATION_FIELDS = {
  resolution: "resolution",
  aspectRatio: "aspect_ratio",
  duration: "duration",
};
const FIRST_FRAME = {
  datatype: "image",
  shape: "scalar",
  minCount: 1,
  maxCount: { kind: "known", value: 1 },
} satisfies ScalarImageInput;
const SOURCE_VIDEO = {
  datatype: "video",
  shape: "scalar",
  minCount: 1,
  maxCount: { kind: "known", value: 1 },
} satisfies VideoInput;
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
const VIDEO_LIMITS = {
  provider: {},
  application: {
    mimeTypes: { kind: "known", value: ["video/mp4"] },
    maxBytes: { kind: "known", value: 62_914_560 },
  },
} satisfies VideoConstraints;
const CLIP_LIMIT = {
  maxDurationMs: { kind: "known", value: 15_000 },
} satisfies VideoConstraints["provider"];
const GENERATION_RATES = {
  "360p": 0.0273,
  "720p": 0.0819,
  "1080p": 0.1229,
  "4k": 0.2457,
};

export const GEMINI_UPSCALE_USD_PER_OUTPUT_SECOND: Readonly<
  Record<string, number>
> = {
  "360p-to-720p": 0.041,
  "720p-to-1080p": 0.041,
  "360p-to-1080p": 0.0819,
  "720p-to-4k": 0.1638,
  "1080p-to-4k": 0.1638,
};

type FalBinding = Extract<CodecBinding, { codec: "fal-json" }>;
// Preserve the strategy/inputs/textPolicy relationship when constructing the shared fal metadata.
type VariantRouting<T = OperationContract> = T extends OperationContract
  ? Pick<T, "strategy" | "inputs" | "textPolicy">
  : never;
type Variant = VariantRouting & {
  slug: string;
  name: string;
  operationId: string;
  node?: "videoUpscale";
  fingerprint: string;
  responseSha256: string;
  schemaFacts: JsonValue;
  pricingFacts: JsonValue;
  mediaLimits?: Omit<OperationContract["constraints"], "request">;
  settings: OperationContract["settings"];
  roleFields: FalBinding["roleFields"];
  settingFields: FalBinding["settingFields"];
};

function variant({
  slug,
  name,
  operationId,
  node,
  fingerprint,
  responseSha256,
  schemaFacts,
  pricingFacts,
  mediaLimits,
  settings,
  roleFields,
  settingFields,
  ...routing
}: Variant): HostedModelContract {
  const endpointId = `google/gemini-omni-flash/v1.2/${slug}`;
  const modelRef = `fal:${endpointId}`;
  const selectionPolicy = {
    outputs: [{ modality: "video", defaultOperationId: operationId }],
  } satisfies HostedModelContract["selectionPolicy"];
  const operation = {
    ...routing,
    schemaVersion: 1,
    contractId: `${modelRef}#${operationId}`,
    modelRef,
    operationId,
    revision: slug === "image-to-video" ? 2 : 1,
    fingerprint,
    profileRefs: [],
    selectionPolicy,
    constraints: {
      request: {
        scope: "application",
        maxBytes: { kind: "known", value: 67_108_864 },
      },
      ...mediaLimits,
    },
    settings,
    binding: {
      codec: "fal-json",
      version: 1,
      endpointId,
      roleFields,
      settingFields,
      ...(settings.duration ? { durationFormat: "integer" } : {}),
      conversions: [],
    },
    routePolicy: { kind: "exact-endpoint", endpointId },
    output: { datatype: "video", decoder: { id: "video-url", version: 1 } },
    approval: {
      state: "candidate",
      reason: "Captured exact fal schema on November 7, 2026.",
    },
    evidence: [
      {
        id: "fal-openapi",
        kind: "provider-schema",
        sourceUrl: `https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=${endpointId}`,
        observedOn: "2026-11-07",
        responseSha256,
        facts: schemaFacts,
      },
      {
        id: "fal-pricing",
        kind: "provider-docs",
        sourceUrl: `https://fal.ai/models/${endpointId}`,
        observedOn: "2026-11-07",
        sections: ["Pricing"],
        facts: pricingFacts,
      },
      {
        id: "application-limits",
        kind: "application-source",
        paths: [
          "packages/wire/src/constants.ts",
          "apps/server/src/domains/muse/constants.ts",
        ],
        facts: { maxRequestBytes: 67_108_864 },
      },
    ],
  } satisfies OperationContract;
  return {
    modelRef,
    display: { name: `Gemini Omni Flash 1.2 ${name}`, vendor: "google" },
    ...(node ? { node } : {}),
    selectionPolicy,
    operations: [operation],
  };
}

export const GEMINI_OMNI_FLASH_12_TEXT_CONTRACT = variant({
  slug: "text-to-video",
  name: "Text to Video",
  operationId: "video-generation",
  fingerprint:
    "sha256:1c30326a4c02fdff002c5df0a2df507bd41845544a09c9a0829e5b61fe882d43",
  responseSha256:
    "0e6c4a5011ca45e3eb7f1819633653198ea5a935113646e231c9fdbdc2fd7656",
  strategy: { id: "text-prompt", version: 1 },
  inputs: {},
  textPolicy: PROMPT,
  roleFields: { prompt: "prompt" },
  settingFields: GENERATION_FIELDS,
  settings: GENERATION_SETTINGS,
  schemaFacts: {
    required: ["prompt"],
    maxPromptLength: 20_000,
    outputSeconds: [3, 15],
  },
  pricingFacts: {
    usdPerOutputSecond: GENERATION_RATES,
    nativeAudioIncluded: true,
  },
});
export const GEMINI_OMNI_FLASH_12_IMAGE_CONTRACT = variant({
  slug: "image-to-video",
  name: "Image to Video",
  operationId: "video-frames",
  fingerprint:
    "sha256:8b226276832d791f1e59ef0ca04e082747c705ec3cf1d632ddd14fe7c2c609a7",
  responseSha256:
    "357998378a8c39754b5433c18b1b87ba3f8bef5694089fc2474de2667b0cc80b",
  strategy: { id: "boundary-frames", version: 1 },
  inputs: {
    firstFrame: FIRST_FRAME,
    lastFrame: { ...FIRST_FRAME, minCount: 0 },
  },
  textPolicy: PROMPT,
  mediaLimits: {
    firstFrame: IMAGE_LIMITS,
    lastFrame: {
      ...IMAGE_LIMITS,
      provider: { maxOutputDurationSeconds: { kind: "known", value: 10 } },
    },
  },
  roleFields: {
    prompt: "prompt",
    firstFrame: "image_url",
    lastFrame: "end_image_url",
  },
  settingFields: GENERATION_FIELDS,
  settings: GENERATION_SETTINGS,
  schemaFacts: {
    required: ["prompt", "image_url"],
    optionalEndFrame: "end_image_url",
    maxOutputSecondsWithEndFrame: 10,
    maxPromptLength: 20_000,
  },
  pricingFacts: {
    usdPerOutputSecond: GENERATION_RATES,
    nativeAudioIncluded: true,
    imageInputsBilled: false,
  },
});
export const GEMINI_OMNI_FLASH_12_EDIT_CONTRACT = variant({
  slug: "edit",
  name: "Edit Video",
  operationId: "video-edit",
  fingerprint:
    "sha256:e9a344c23e75970d5297f6d11ef79a6646cbdcc31f68585a4fb247d4444172e3",
  responseSha256:
    "6524df7cdbccbbd4885560a1f1bfe3229cede3ed91d94bc0cc205f1ee1852123",
  strategy: { id: "single-video", version: 1 },
  inputs: { sourceVideo: SOURCE_VIDEO },
  textPolicy: PROMPT,
  mediaLimits: { sourceVideo: { ...VIDEO_LIMITS, provider: CLIP_LIMIT } },
  roleFields: { prompt: "prompt", sourceVideo: "video_url" },
  settingFields: { resolution: "resolution" },
  settings: { resolution: RESOLUTION },
  schemaFacts: {
    required: ["prompt", "video_url"],
    maxClipSeconds: 15,
    maxPromptLength: 20_000,
  },
  pricingFacts: { usdPerEditedOutputSecond: GENERATION_RATES },
});
export const GEMINI_OMNI_FLASH_12_EXTEND_CONTRACT = variant({
  slug: "extend",
  name: "Extend Video",
  operationId: "video-extend",
  fingerprint:
    "sha256:e23d83a5987d8a77dcda876d269941396cea4aa8b025d3d40272a0c6a1c23bdf",
  responseSha256:
    "d2977e6bc4e3d8d34000e9199f9ce4d396e3ed48247e68f9aeaa5d67b01475fe",
  strategy: { id: "single-video", version: 1 },
  inputs: { sourceVideo: SOURCE_VIDEO },
  textPolicy: PROMPT,
  mediaLimits: { sourceVideo: VIDEO_LIMITS },
  roleFields: { prompt: "prompt", sourceVideo: "video_url" },
  settingFields: { resolution: "resolution", duration: "duration" },
  settings: { resolution: RESOLUTION, duration: { ...DURATION, maximum: 10 } },
  schemaFacts: {
    required: ["prompt", "video_url"],
    sourceConditioningSeconds: 10,
    additionalSeconds: [3, 10],
    maxPromptLength: 20_000,
  },
  pricingFacts: { usdPerNewOutputSecond: GENERATION_RATES, inputBilled: false },
});
export const GEMINI_OMNI_FLASH_12_UPSCALE_CONTRACT = variant({
  slug: "upscale",
  name: "Upscale Video",
  operationId: "upscale",
  node: "videoUpscale",
  fingerprint:
    "sha256:48e07c5e449d7a71cc5b1fa28bd5e6ac87db783644b10dcaf49443e38a58ac71",
  responseSha256:
    "077081243479abc96271386ef57dc50599cface9ac8708d7699928eb6bd88891",
  strategy: { id: "single-video", version: 1 },
  inputs: { sourceVideo: SOURCE_VIDEO },
  textPolicy: { kind: "none" },
  mediaLimits: {
    sourceVideo: {
      ...VIDEO_LIMITS,
      provider: {
        ...CLIP_LIMIT,
        higherResolutionTargets: { "720p": 720, "1080p": 1080, "4k": 2160 },
      },
    },
  },
  roleFields: { sourceVideo: "video_url" },
  settingFields: { targetResolution: "resolution" },
  settings: {
    targetResolution: {
      ...RESOLUTION,
      values: ["720p", "1080p", "4k"],
      default: { kind: "value", value: "1080p" },
    },
  },
  schemaFacts: {
    required: ["video_url"],
    maxClipSeconds: 15,
    targetMustExceedSource: true,
  },
  pricingFacts: {
    approximateUsdPerOutputSecond: GEMINI_UPSCALE_USD_PER_OUTPUT_SECOND,
  },
});
export const GEMINI_OMNI_FLASH_12_VARIANTS = [
  GEMINI_OMNI_FLASH_12_TEXT_CONTRACT,
  GEMINI_OMNI_FLASH_12_IMAGE_CONTRACT,
  GEMINI_OMNI_FLASH_12_EDIT_CONTRACT,
  GEMINI_OMNI_FLASH_12_EXTEND_CONTRACT,
  GEMINI_OMNI_FLASH_12_UPSCALE_CONTRACT,
];
