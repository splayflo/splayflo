import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type {
  Evidence,
  HostedModelContract,
  KieImageBinding,
  OperationContract,
} from "@splayflo/models/contracts/types";

const modelRef = "kie:minimax-h3-image";
const shared = {
  schemaVersion: 1,
  modelRef,
  revision: 1,
  profileRefs: [],
  selectionPolicy: {
    outputs: [
      {
        modality: "image",
        defaultOperationId: "image-generation",
        imageOperationId: "image-references",
      },
    ],
  },
  textPolicy: {
    kind: "prompt",
    requirement: "required",
    context: "prepend",
    composerVersion: 1,
    maxLength: 5000,
    blank: "omit",
  },
  settings: {
    aspectRatio: {
      type: "string",
      default: { kind: "value", value: "auto" },
      allowedOrigins: ["explicit", "operation-default"],
      values: [
        "auto",
        "1:1",
        "5:4",
        "4:3",
        "3:2",
        "16:9",
        "21:9",
        "4:5",
        "3:4",
        "2:3",
        "9:16",
      ],
    },
    imageSize: {
      type: "string",
      default: { kind: "value", value: "2K" },
      allowedOrigins: ["explicit", "operation-default"],
      values: ["1K", "2K", "4K"],
    },
    outputFormat: {
      type: "string",
      default: { kind: "value", value: "png" },
      allowedOrigins: ["explicit", "operation-default"],
      values: ["png", "jpeg"],
    },
    seed: {
      type: "integer",
      default: { kind: "provider-default" },
      allowedOrigins: ["explicit", "generated"],
      minimum: 0,
      maximum: 2_147_483_647,
      minimumScope: "provider",
      maximumScope: "provider",
    },
    expandPrompt: {
      type: "boolean",
      default: { kind: "value", value: true },
      allowedOrigins: ["explicit", "operation-default"],
    },
  },
  output: { datatype: "image", decoder: { id: "kie-image-url", version: 1 } },
  approval: { state: "candidate", reason: "Kie schema captured for review." },
} satisfies Partial<OperationContract>;

const binding = {
  codec: "kie-image-json",
  version: 1,
  settingFields: {
    aspectRatio: "aspect_ratio",
    imageSize: "resolution",
    outputFormat: "output_format",
    seed: "seed",
    expandPrompt: "expand_prompt",
  },
  conversions: [],
  jpegValue: "jpeg",
} satisfies Omit<KieImageBinding, "endpointId" | "roleFields">;

const applicationEvidence = {
  id: "captured-kie-image-market",
  kind: "application-source",
  paths: [
    "evidence:ab7c1111b15f18bd285acba3b855abbf0d1bae46f789fef2cff4dd9d2301cd62",
  ],
  facts: { unexposedInputs: ["width", "height"], resultArrayKey: "resultUrls" },
} satisfies Evidence;

export const KIE_MINIMAX_H3_IMAGE_CONTRACT: HostedModelContract = {
  modelRef,
  display: { name: "MiniMax H3 Image", vendor: "minimax" },
  selectionPolicy: shared.selectionPolicy,
  operations: [
    {
      ...shared,
      contractId: `${modelRef}#image-generation`,
      operationId: "image-generation",
      fingerprint:
        "sha256:e49d613532972e15b609e316492b47e1ece93e6c7153585f1151755467599868",
      strategy: { id: "text-prompt", version: 1 },
      inputs: {},
      constraints: {
        request: {
          scope: "application",
          maxBytes: { kind: "known", value: 15 * 1024 * 1024 },
        },
      },
      binding: {
        ...binding,
        endpointId: "minimax-h3/text-to-image",
        roleFields: { prompt: "prompt" },
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "minimax-h3/text-to-image",
      },
      evidence: [
        {
          id: "kie-h3-text-to-image-2026-11-17",
          kind: "provider-schema",
          sourceUrl: "https://docs.kie.ai/market/minimax-h3/text-to-image.md",
          observedOn: "2026-11-17",
          responseSha256:
            "bb6123bd95e698f90c730b268d0650ff7796d27f9ff4d3989bfd8e2d6a3afe4b",
          facts: { endpoint: "minimax-h3/text-to-image" },
        },
        applicationEvidence,
      ],
    },
    {
      ...shared,
      contractId: `${modelRef}#image-references`,
      operationId: "image-references",
      fingerprint:
        "sha256:b1e4ed8e75e935aba6d1d72c262fee790a2595b4f8123f5db8ce5b0a69fa4183",
      strategy: { id: "reference-images", version: 1 },
      inputs: {
        references: {
          datatype: "image",
          shape: "ordered-array",
          minCount: 1,
          maxCount: { kind: "known", value: 16 },
        },
      },
      constraints: {
        request: {
          scope: "application",
          maxBytes: { kind: "known", value: MAX_IMAGE_REQUEST_BYTES },
        },
        references: {
          provider: {
            mimeTypes: {
              kind: "known",
              value: [
                "image/jpeg",
                "image/png",
                "image/webp",
                "image/heic",
                "image/bmp",
              ],
            },
            maxBytes: { kind: "known", value: 20_000_000 },
            maxPixels: { kind: "known", value: 64_000_000 },
            alpha: "allowed",
          },
          application: {
            mimeTypes: {
              kind: "known",
              value: ["image/jpeg", "image/png", "image/webp"],
            },
            maxBytes: { kind: "known", value: MAX_INPUT_IMAGE_BYTES },
          },
        },
      },
      binding: {
        ...binding,
        endpointId: "minimax-h3/image-edit",
        roleFields: { prompt: "prompt", references: "image_urls" },
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "minimax-h3/image-edit",
      },
      evidence: [
        {
          id: "kie-h3-image-edit-2026-11-17",
          kind: "provider-schema",
          sourceUrl: "https://docs.kie.ai/market/minimax-h3/image-edit.md",
          observedOn: "2026-11-17",
          responseSha256:
            "dda36ef82dc4c2ba180c31bbef62e6ca9604973e7bd84816ac50949cc7c5a609",
          facts: {
            endpoint: "minimax-h3/image-edit",
            maxReferences: 16,
            maxPixels: 64_000_000,
            transparentBackgroundFill: "white",
          },
        },
        applicationEvidence,
      ],
    },
  ],
};
