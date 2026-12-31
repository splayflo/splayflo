import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const SAM_3D_OBJECTS_ENDPOINT = "fal-ai/sam-3/3d-objects";
const SELECTION: HostedModelContract["selectionPolicy"] = {
  outputs: [{ modality: "model", defaultOperationId: "model-from-image" }],
};

/**
 * The candidate record; `REVIEWED_CONTRACTS` grants an approved copy. The
 * object to cut out is a required prompt: fal's own default is `"car"`, so a
 * run that names nothing would segment a car.
 */
export const SAM_3D_OBJECTS_CONTRACT: HostedModelContract = {
  modelRef: "fal:fal-ai/sam-3/3d-objects",
  display: { name: "SAM 3D Objects", vendor: "meta" },
  node: "model3d",
  selectionPolicy: SELECTION,
  operations: [
    {
      schemaVersion: 1,
      contractId: "fal:fal-ai/sam-3/3d-objects#model-from-image",
      modelRef: "fal:fal-ai/sam-3/3d-objects",
      operationId: "model-from-image",
      revision: 2,
      fingerprint:
        "sha256:eedc516a05364e512d6c0a9b0070ae88d4fbb1757585780378cf5b2709473bf0",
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
      textPolicy: {
        kind: "prompt",
        requirement: "required",
        context: "reject",
        composerVersion: 1,
        blank: "omit",
      },
      constraints: {
        sourceImage: {
          provider: {
            mimeTypes: { kind: "unknown" },
            maxBytes: { kind: "unknown" },
            rawDimensions: { kind: "unknown" },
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
        // fal's default is false (colors per vertex); the card sends it.
        exportTexturedGlb: {
          type: "boolean",
          default: { kind: "value", value: false },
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
        endpointId: SAM_3D_OBJECTS_ENDPOINT,
        roleFields: { sourceImage: "image_url", prompt: "prompt" },
        settingFields: {
          exportTexturedGlb: "export_textured_glb",
          seed: "seed",
        },
        conversions: [],
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: SAM_3D_OBJECTS_ENDPOINT,
      },
      // `model_glb` is the combined scene; the splat and the zip are never
      // fetched. An answer with no `model_glb`, or an empty `metadata`, found
      // nothing.
      output: {
        datatype: "model",
        decoder: {
          id: "model-file",
          version: 1,
          paths: ["model_glb"],
          noMatchPath: "metadata",
        },
      },
      approval: {
        state: "candidate",
        reason:
          "Captured fal schema 2026-10-25 and fal's price text; conformance case and grant in REVIEWED_CONTRACTS; no paid run for testing",
      },
      evidence: [
        {
          id: "schema-2026-10-25",
          kind: "provider-schema",
          sourceUrl:
            "https://api.fal.ai/v1/models?endpoint_id=fal-ai%2Fsam-3%2F3d-objects&expand=openapi-3.0",
          observedOn: "2026-10-25",
          responseSha256:
            "cd692086ac8636df8b0dec7bfd6bc9fdd02d9d8c0c0626d7136572458c6ea3fe",
          facts: {
            endpoint: SAM_3D_OBJECTS_ENDPOINT,
            inputRequired: ["image_url"],
            inputPropertyNames: [
              "box_prompts",
              "detection_threshold",
              "enable_safety_checker",
              "export_textured_glb",
              "image_url",
              "mask_urls",
              "point_prompts",
              "pointmap_url",
              "prompt",
              "seed",
            ],
            promptDefault: "car",
            exportTexturedGlbDefault: false,
            outputRequired: ["gaussian_splat", "metadata"],
            outputModelField: "model_glb",
            providerImageLimitsPublished: false,
          },
        },
        {
          id: "pricing-2026-10-25",
          kind: "provider-docs",
          sourceUrl: `https://fal.ai/models/${SAM_3D_OBJECTS_ENDPOINT}`,
          observedOn: "2026-10-25",
          sections: ["Pricing", "SAM 3D developer guide"],
          facts: {
            usdPerGeneration: 0.02,
            minimumShortSidePx: 512,
            recommendedShortSidePx: 1024,
            multiObjectPriceUnpublished: true,
          },
        },
        {
          id: "observed-results-2026-10-23",
          kind: "application-source",
          paths: [
            "evidence:c128061936786783c251479d411ebc2d2b4660e2f2f6b0e34ea82f08071bb1be",
          ],
          facts: {
            answer:
              "a plain GLB under model_glb (no extension, no compression), one mesh, colors per vertex; the splat and the zip beside it",
          },
        },
      ],
    },
  ],
};
