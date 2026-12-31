import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const FAL_MUSEIMAGE_CONTRACT: HostedModelContract = {
  modelRef: "fal:meta/muse-image",
  display: {
    name: "Muse Image",
  },
  selectionPolicy: {
    outputs: [
      {
        modality: "image",
        defaultOperationId: "image-references",
        imageOperationId: "image-references",
      },
    ],
  },
  operations: [
    {
      schemaVersion: 1,
      contractId: "fal:meta/muse-image#image-references",
      modelRef: "fal:meta/muse-image",
      operationId: "image-references",
      revision: 1,
      fingerprint:
        "sha256:b094ef1b150814f33cc659f62b45e6c33159ea2446f14200bffbbf192769c9ff",
      profileRefs: [
        {
          id: "reference-images",
          revision: 1,
        },
      ],
      selectionPolicy: {
        outputs: [
          {
            modality: "image",
            defaultOperationId: "image-references",
            imageOperationId: "image-references",
          },
        ],
      },
      strategy: {
        id: "reference-images",
        version: 1,
      },
      inputs: {
        references: {
          datatype: "image",
          shape: "ordered-array",
          minCount: 1,
          maxCount: { kind: "known", value: 10 },
        },
      },
      textPolicy: {
        kind: "prompt",
        requirement: "required",
        context: "prepend",
        composerVersion: 1,
        blank: "omit",
      },
      constraints: {
        request: {
          scope: "application",
          maxBytes: {
            kind: "known",
            value: MAX_IMAGE_REQUEST_BYTES,
          },
        },
        references: {
          provider: {
            mimeTypes: {
              kind: "unknown",
            },
            maxBytes: {
              kind: "unknown",
            },
            rawDimensions: {
              kind: "unknown",
            },
            alpha: "unknown",
          },
          application: {
            mimeTypes: {
              kind: "known",
              value: ["image/jpeg", "image/png", "image/webp"],
            },
            maxBytes: {
              kind: "known",
              value: MAX_INPUT_IMAGE_BYTES,
            },
          },
        },
      },
      settings: {
        outputFormat: {
          type: "string",
          default: { kind: "value", value: "webp" },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["jpeg", "png", "webp"],
        },
      },
      binding: {
        codec: "fal-json",
        version: 1,
        settingFields: { outputFormat: "output_format" },
        conversions: [],
        endpointId: "meta/muse-image/edit",
        roleFields: { prompt: "prompt", references: "image_urls" },
        outputCountField: "num_images",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "meta/muse-image/edit",
      },
      output: {
        datatype: "image",
        decoder: {
          id: "single-image-url",
          version: 1,
          field: "images",
        },
      },
      approval: {
        state: "candidate",
        reason:
          "Captured fal edit schema; exact codec and admission conformance required before approval",
      },
      evidence: [
        {
          id: "schema-2026-11-10",
          kind: "provider-schema",
          sourceUrl:
            "https://api.fal.ai/v1/models?endpoint_id=meta/muse-image/edit&expand=openapi-3.0",
          observedOn: "2026-11-10",
          responseSha256:
            "73d3e379746dad12c86bdd9937eeac2892238c2fb9ef579d746c1eb6dfea86a9",
          facts: {
            endpoint: "meta/muse-image/edit",
            maxReferences: 10,
            maskSupported: false,
          },
        },
        {
          id: "captured-schema",
          kind: "application-source",
          paths: [
            "evidence:81a4a8a9435d280b016f4558e04b3d73bd72bf3c841a2dd2b9cd1364852ed7d6",
          ],
          facts: {
            unexposedInputs:
              "aspect_ratio only selects shape at roughly 2.5 megapixels; no resolution, lossless, or compression setting is published; sync_mode remains false",
          },
        },
      ],
    },
  ],
} satisfies HostedModelContract;
