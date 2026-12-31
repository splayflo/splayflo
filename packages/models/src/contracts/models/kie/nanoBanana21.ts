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

const modelRef = "kie:nano-banana-2-1";
const endpointId = "nano-banana-2-1";
const evidence: readonly Evidence[] = [
  {
    id: "kie-nano-banana-2-1-2026-11-17",
    kind: "provider-schema",
    sourceUrl: "https://docs.kie.ai/market/google/nanobanana-2-1.md",
    observedOn: "2026-11-17",
    responseSha256:
      "743729cc49febd2fb3c47963741ad6c38084cfc8f1eedcb1f8d89ecfb151c7bb",
    facts: { endpoint: "nano-banana-2-1", maxReferences: 10 },
  },
  {
    id: "captured-kie-image-market",
    kind: "application-source",
    paths: [
      "evidence:ab7c1111b15f18bd285acba3b855abbf0d1bae46f789fef2cff4dd9d2301cd62",
    ],
    facts: { jpegValue: "jpg", resultArrayKey: "resultUrls" },
  },
];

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
    maxLength: 20_000,
    blank: "omit",
  },
  settings: {
    aspectRatio: {
      type: "string",
      default: { kind: "value", value: "auto" },
      allowedOrigins: ["explicit", "operation-default"],
      values: [
        "1:1",
        "2:3",
        "3:2",
        "1:4",
        "4:1",
        "3:4",
        "4:3",
        "4:5",
        "5:4",
        "1:8",
        "8:1",
        "9:16",
        "16:9",
        "21:9",
        "auto",
      ],
    },
    imageSize: {
      type: "string",
      default: { kind: "value", value: "1K" },
      allowedOrigins: ["explicit", "operation-default"],
      values: ["1K", "2K", "4K"],
    },
    outputFormat: {
      type: "string",
      default: { kind: "value", value: "jpeg" },
      allowedOrigins: ["explicit", "operation-default"],
      values: ["png", "jpeg"],
    },
  },
  routePolicy: { kind: "exact-endpoint", endpointId },
  output: { datatype: "image", decoder: { id: "kie-image-url", version: 1 } },
  approval: { state: "candidate", reason: "Kie schema captured for review." },
  evidence,
} satisfies Partial<OperationContract>;

const binding = {
  codec: "kie-image-json",
  version: 1,
  endpointId,
  settingFields: {
    aspectRatio: "aspect_ratio",
    imageSize: "resolution",
    outputFormat: "output_format",
  },
  conversions: [],
  jpegValue: "jpg",
} satisfies Omit<KieImageBinding, "roleFields">;

export const KIE_NANO_BANANA_21_CONTRACT: HostedModelContract = {
  modelRef,
  display: { name: "Nano Banana 2.1", vendor: "google" },
  selectionPolicy: shared.selectionPolicy,
  operations: [
    {
      ...shared,
      contractId: `${modelRef}#image-generation`,
      operationId: "image-generation",
      fingerprint:
        "sha256:8fd0df44697a74d997cea7f5817aeef1196080a654773f47386003ecff651bbd",
      strategy: { id: "text-prompt", version: 1 },
      inputs: {},
      constraints: {
        request: {
          scope: "application",
          maxBytes: { kind: "known", value: 15 * 1024 * 1024 },
        },
      },
      binding: { ...binding, roleFields: { prompt: "prompt" } },
    },
    {
      ...shared,
      contractId: `${modelRef}#image-references`,
      operationId: "image-references",
      fingerprint:
        "sha256:99ac4b3cba1e9a4ad235b8220ab9da118bebcd85161e2ffc4bea0bb21e3a91d9",
      strategy: { id: "reference-images", version: 1 },
      inputs: {
        references: {
          datatype: "image",
          shape: "ordered-array",
          minCount: 1,
          maxCount: { kind: "known", value: 10 },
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
              value: ["image/jpeg", "image/png", "image/webp"],
            },
            maxBytes: { kind: "known", value: 30_000_000 },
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
        roleFields: { prompt: "prompt", references: "image_input" },
      },
    },
  ],
};
