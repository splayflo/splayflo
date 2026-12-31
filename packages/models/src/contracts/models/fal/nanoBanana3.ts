import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type {
  HostedModelContract,
  OperationContract,
  SettingDomain,
} from "@splayflo/models/contracts/types";

export const NANO_BANANA_3_REVIEWED_ON = "2026-12-09";
export const NANO_BANANA_3_MODEL = "fal:google/nano-banana-3";
export const NANO_BANANA_3_UPSAMPLE_MODEL = "fal:google/nano-banana-3/upsample";

const ENDPOINT = "google/nano-banana-3";
const UPSAMPLE_ENDPOINT = "google/nano-banana-3/upsample";
const SELECTION: HostedModelContract["selectionPolicy"] = {
  outputs: [
    {
      modality: "image",
      defaultOperationId: "image-generation",
      imageOperationId: "image-references",
    },
  ],
};
const UPSAMPLE_SELECTION: HostedModelContract["selectionPolicy"] = {
  outputs: [{ modality: "image", defaultOperationId: "upscale" }],
};

function stringSetting(
  values: readonly string[],
  initial: string
): SettingDomain {
  return {
    type: "string",
    values,
    default: { kind: "value", value: initial },
    allowedOrigins: ["explicit", "operation-default"],
  };
}

const OUTPUT_FORMAT = stringSetting(["webp", "png", "jpeg"], "webp");
const IMAGE_SETTINGS: OperationContract["settings"] = {
  aspectRatio: stringSetting(
    [
      "auto",
      "21:9",
      "16:9",
      "3:2",
      "4:3",
      "5:4",
      "1:1",
      "4:5",
      "3:4",
      "2:3",
      "9:16",
      "4:1",
      "1:4",
      "8:1",
      "1:8",
    ],
    "auto"
  ),
  imageSize: stringSetting(["1K", "2K", "4K"], "1K"),
  background: stringSetting(["auto", "transparent", "opaque"], "auto"),
  outputFormat: OUTPUT_FORMAT,
  seed: {
    type: "integer",
    minimum: 0,
    minimumScope: "application",
    default: { kind: "provider-default" },
    allowedOrigins: ["explicit", "generated"],
  },
};
const IMAGE_LIMITS: NonNullable<
  OperationContract["constraints"]["sourceImage"]
> = {
  provider: {
    mimeTypes: { kind: "unknown" },
    maxBytes: { kind: "unknown" },
    rawDimensions: { kind: "unknown" },
    alpha: "unknown",
  },
  application: {
    mimeTypes: {
      kind: "known",
      value: ["image/jpeg", "image/png", "image/webp"],
    },
    maxBytes: { kind: "known", value: MAX_INPUT_IMAGE_BYTES },
  },
};
const IMAGE_OUTPUT: OperationContract["output"] = {
  datatype: "image",
  decoder: { id: "single-image-url", version: 1, field: "images" },
};
const APPROVAL: OperationContract["approval"] = {
  state: "candidate",
  reason: "Exact fal schema and mock conformance",
};
const SCHEMAS = {
  generation:
    "9ddbc10e88d4c0f86f8d971601cfdefa81b129ef72b07edf0d76f6874d63fd02",
  edit: "c565de8344291fa56e0dc057ff231e120515ee6f179753325033ac5994ceea20",
  upsample: "b7ac5ea1f767cd9a149832c7d1d0fe2a80cc53c97721cf200e4aef0989bfe3cd",
};

function schemaEvidence(
  mode: keyof typeof SCHEMAS,
  endpointId: string
): OperationContract["evidence"] {
  const snapshot = mode === "generation" ? "" : `-${mode}`;
  return [
    {
      id: `schema-${mode}-${NANO_BANANA_3_REVIEWED_ON}`,
      kind: "provider-schema",
      sourceUrl: `https://api.fal.ai/v1/models?endpoint_id=${encodeURIComponent(endpointId)}&expand=openapi-3.0`,
      observedOn: NANO_BANANA_3_REVIEWED_ON,
      responseSha256: SCHEMAS[mode],
      facts: { endpoint: endpointId, outputField: "images" },
    },
    {
      id: "captured-schema",
      kind: "application-source",
      paths: [
        `Nano Banana 3${snapshot} schema, ${NANO_BANANA_3_REVIEWED_ON}`,
      ],
      facts: {
        maximumResolution: "4K",
        outputsPerRun: 1,
      },
    },
  ];
}

function imageOperation(
  mode: "generation" | "edit",
  fingerprint: string
): OperationContract {
  const edit = mode === "edit";
  const operationId = edit ? "image-references" : "image-generation";
  const endpointId = edit ? `${ENDPOINT}/edit` : ENDPOINT;
  const common = {
    schemaVersion: 1,
    contractId: `${NANO_BANANA_3_MODEL}#${operationId}`,
    modelRef: NANO_BANANA_3_MODEL,
    operationId,
    revision: 1,
    fingerprint,
    profileRefs: edit ? [{ id: "reference-images", revision: 1 }] : [],
    selectionPolicy: SELECTION,
    textPolicy: {
      kind: "prompt",
      requirement: "required",
      context: "prepend",
      composerVersion: 1,
      blank: "omit",
      maxLength: 50_000,
    },
    constraints: {
      request: {
        scope: "application",
        maxBytes: {
          kind: "known",
          value: edit ? MAX_IMAGE_REQUEST_BYTES : 15_728_640,
        },
      },
      ...(edit ? { references: IMAGE_LIMITS } : {}),
    },
    settings: IMAGE_SETTINGS,
    binding: {
      codec: "fal-json",
      version: 1,
      endpointId,
      roleFields: edit
        ? { prompt: "prompt", references: "image_urls" }
        : { prompt: "prompt" },
      settingFields: {
        aspectRatio: "aspect_ratio",
        imageSize: "resolution",
        background: "background",
        outputFormat: "output_format",
        seed: "seed",
      },
      conversions: [],
      outputCountField: "num_images",
    },
    routePolicy: { kind: "exact-endpoint", endpointId },
    output: IMAGE_OUTPUT,
    approval: APPROVAL,
    evidence: schemaEvidence(mode, endpointId),
  } satisfies Omit<OperationContract, "strategy" | "inputs">;
  return edit
    ? {
        ...common,
        strategy: { id: "reference-images", version: 1 },
        inputs: {
          references: {
            datatype: "image",
            shape: "ordered-array",
            minCount: 1,
            maxCount: { kind: "known", value: 14 },
          },
        },
      }
    : {
        ...common,
        strategy: { id: "text-prompt", version: 1 },
        inputs: {},
      };
}

export const NANO_BANANA_3_CONTRACTS: readonly HostedModelContract[] = [
  {
    modelRef: NANO_BANANA_3_MODEL,
    display: { name: "Nano Banana 3", vendor: "google" },
    selectionPolicy: SELECTION,
    operations: [
      imageOperation(
        "generation",
        "sha256:9dc528928ec0c8ab12b5c241d5b6aae2f6ff5e7a4398114f9d26fde114044779"
      ),
      imageOperation(
        "edit",
        "sha256:dbfa36a765ed2d9e41d4533b461df5b66b42f4862c87cdc2c27be060b5d7a9ff"
      ),
    ],
  },
  {
    modelRef: NANO_BANANA_3_UPSAMPLE_MODEL,
    display: { name: "Nano Banana 3 Upsample", vendor: "google" },
    node: "imageUpscale",
    selectionPolicy: UPSAMPLE_SELECTION,
    operations: [
      {
        schemaVersion: 1,
        contractId: `${NANO_BANANA_3_UPSAMPLE_MODEL}#upscale`,
        modelRef: NANO_BANANA_3_UPSAMPLE_MODEL,
        operationId: "upscale",
        revision: 1,
        fingerprint:
          "sha256:de9095e0ceebbaa2c2966257b540e045b088c61ada982e5665c76875cfb8b29e",
        profileRefs: [],
        selectionPolicy: UPSAMPLE_SELECTION,
        strategy: { id: "single-image", version: 1 },
        inputs: {
          sourceImage: {
            datatype: "image",
            shape: "scalar",
            minCount: 1,
            maxCount: { kind: "known", value: 1 },
          },
        },
        textPolicy: { kind: "none" },
        constraints: {
          sourceImage: IMAGE_LIMITS,
          request: {
            scope: "application",
            maxBytes: { kind: "known", value: MAX_IMAGE_REQUEST_BYTES },
          },
        },
        settings: {
          resolution: stringSetting(["2K", "4K"], "2K"),
          outputFormat: OUTPUT_FORMAT,
        },
        binding: {
          codec: "fal-json",
          version: 1,
          endpointId: UPSAMPLE_ENDPOINT,
          roleFields: { sourceImage: "image_urls" },
          settingFields: {
            resolution: "resolution",
            outputFormat: "output_format",
          },
          conversions: [],
        },
        routePolicy: { kind: "exact-endpoint", endpointId: UPSAMPLE_ENDPOINT },
        output: IMAGE_OUTPUT,
        approval: APPROVAL,
        evidence: schemaEvidence("upsample", UPSAMPLE_ENDPOINT),
      },
    ],
  },
];
