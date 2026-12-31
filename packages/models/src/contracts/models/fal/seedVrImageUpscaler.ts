import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

const ENDPOINT = "fal-ai/seedvr/upscale/image";
const MODEL = `fal:${ENDPOINT}`;
const SELECTION: HostedModelContract["selectionPolicy"] = {
  outputs: [{ modality: "image", defaultOperationId: "upscale" }],
};

export const SEED_VR_IMAGE_UPSCALER_CONTRACT: HostedModelContract = {
  modelRef: MODEL,
  display: { name: "SeedVR2", vendor: "fal-ai" },
  node: "imageUpscale",
  selectionPolicy: SELECTION,
  operations: [
    {
      schemaVersion: 1,
      contractId: `${MODEL}#upscale`,
      modelRef: MODEL,
      operationId: "upscale",
      revision: 1,
      fingerprint:
        "sha256:75173b667c25368f5f2a6ed32afbe7b56fd6d6b714de0603dee2305912bce564",
      profileRefs: [],
      selectionPolicy: SELECTION,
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
        sourceImage: {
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
        },
        request: {
          scope: "application",
          maxBytes: { kind: "known", value: MAX_IMAGE_REQUEST_BYTES },
        },
        seed: {
          providerRange: { kind: "unknown" },
          applicationMinimum: { kind: "known", value: 0 },
        },
      },
      settings: {
        upscaleFactor: {
          type: "number",
          minimum: 1,
          maximum: 10,
          minimumScope: "provider",
          maximumScope: "provider",
          default: { kind: "value", value: 2 },
          allowedOrigins: ["explicit", "operation-default"],
        },
        noiseScale: {
          type: "number",
          minimum: 0,
          maximum: 1,
          minimumScope: "provider",
          maximumScope: "provider",
          default: { kind: "value", value: 0.1 },
          allowedOrigins: ["explicit", "operation-default"],
        },
        outputFormat: {
          type: "string",
          values: ["jpg", "png", "webp"],
          default: { kind: "value", value: "webp" },
          allowedOrigins: ["explicit", "operation-default"],
        },
        seed: {
          type: "integer",
          minimum: 0,
          minimumScope: "application",
          default: { kind: "provider-default" },
          allowedOrigins: ["explicit", "generated"],
        },
      },
      binding: {
        codec: "fal-json",
        version: 1,
        endpointId: ENDPOINT,
        roleFields: { sourceImage: "image_url" },
        settingFields: {
          upscaleFactor: "upscale_factor",
          noiseScale: "noise_scale",
          outputFormat: "output_format",
          seed: "seed",
        },
        conversions: [],
      },
      routePolicy: { kind: "exact-endpoint", endpointId: ENDPOINT },
      output: {
        datatype: "image",
        decoder: { id: "single-image-url", version: 1, field: "image" },
      },
      approval: {
        state: "candidate",
        reason:
          "Captured fal schema and independent conformance; no paid verification run",
      },
      evidence: [
        {
          id: "schema-2026-11-16",
          kind: "provider-schema",
          sourceUrl:
            "https://api.fal.ai/v1/models?endpoint_id=fal-ai%2Fseedvr%2Fupscale%2Fimage&expand=openapi-3.0",
          observedOn: "2026-11-16",
          responseSha256:
            "b3fd744c1d4c5653b7a833f8714e47bf3ec59a5dfa504f21bbfd19f7228be54c",
          facts: {
            endpoint: ENDPOINT,
            inputRequired: ["image_url"],
            inputPropertyNames: [
              "enable_safety_checker",
              "image_url",
              "noise_scale",
              "output_format",
              "seed",
              "sync_mode",
              "target_resolution",
              "upscale_factor",
              "upscale_mode",
            ],
            outputRequired: ["image", "seed"],
            providerImageLimitsPublished: false,
          },
        },
      ],
    },
  ],
};
