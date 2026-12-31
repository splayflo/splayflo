import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const NANOBANANA21_CONTRACT: HostedModelContract = {
  modelRef: "fal:google/nano-banana-2.1",
  display: {
    name: "Nano Banana 2.1",
  },
  selectionPolicy: {
    outputs: [
      {
        modality: "image",
        defaultOperationId: "image-generation",
        imageOperationId: "image-references",
      },
    ],
  },
  operations: [
    {
      schemaVersion: 1,
      contractId: "fal:google/nano-banana-2.1#image-generation",
      modelRef: "fal:google/nano-banana-2.1",
      operationId: "image-generation",
      revision: 1,
      fingerprint:
        "sha256:e69f73158aa2adea5ff53f5e7937e21fd57b7449e169ac9af0c3e68c3c6d4c4c",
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
      strategy: {
        id: "text-prompt",
        version: 1,
      },
      inputs: {},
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
            value: 15_728_640,
          },
        },
      },
      settings: {
        aspectRatio: {
          type: "string",
          default: {
            kind: "value",
            value: "auto",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: [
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
        },
        imageSize: {
          type: "string",
          default: {
            kind: "value",
            value: "1K",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["1K", "2K", "4K"],
        },
        outputFormat: {
          type: "string",
          default: {
            kind: "value",
            value: "png",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["jpeg", "png", "webp"],
        },
        seed: {
          type: "integer",
          default: {
            kind: "provider-default",
          },
          allowedOrigins: ["explicit", "generated"],
          minimum: 0,
          minimumScope: "application",
        },
      },
      binding: {
        codec: "fal-json",
        version: 1,
        settingFields: {
          aspectRatio: "aspect_ratio",
          imageSize: "resolution",
          outputFormat: "output_format",
          seed: "seed",
        },
        conversions: [],
        endpointId: "google/nano-banana-2.1",
        roleFields: {
          prompt: "prompt",
        },
        outputCountField: "num_images",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "google/nano-banana-2.1",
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
          "Captured media facts; private mock codec conformance required before preview approval; production activation belongs to E",
      },
      evidence: [
        {
          id: "schema-2026-10-07",
          kind: "provider-schema",
          sourceUrl:
            "https://api.fal.ai/v1/models?endpoint_id=google/nano-banana-2.1&expand=openapi-3.0",
          observedOn: "2026-10-07",
          responseSha256:
            "5dedd976d259763f3b33959fe1303e2fe0e2581e619d530e6d0264eeffad1d04",
          facts: {
            endpoint: "google/nano-banana-2.1",
            maxReferences: null,
            maskSupported: false,
          },
        },
        {
          id: "captured-schema",
          kind: "application-source",
          paths: [
            "evidence:e054ea71ad088ec251233ffbb4e1d5c0746bcfff8df7100945b216c780300211",
          ],
          facts: {
            unexposedInputs:
              "thinking_level, enable_web_search, safety_tolerance, system_prompt and limit_generations stay at the provider default; num_images is fixed at one",
          },
        },
      ],
    },
    {
      schemaVersion: 1,
      contractId: "fal:google/nano-banana-2.1#image-references",
      modelRef: "fal:google/nano-banana-2.1",
      operationId: "image-references",
      revision: 3,
      fingerprint:
        "sha256:cf649d46f4f89640379a0dc4c54b080d4552729f9262baa8d8c6457ecca95899",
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
            defaultOperationId: "image-generation",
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
          maxCount: {
            kind: "known",
            value: 14,
          },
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
        aspectRatio: {
          type: "string",
          default: {
            kind: "value",
            value: "auto",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: [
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
        },
        imageSize: {
          type: "string",
          default: {
            kind: "value",
            value: "1K",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["1K", "2K", "4K"],
        },
        outputFormat: {
          type: "string",
          default: {
            kind: "value",
            value: "png",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["jpeg", "png", "webp"],
        },
        seed: {
          type: "integer",
          default: {
            kind: "provider-default",
          },
          allowedOrigins: ["explicit", "generated"],
          minimum: 0,
          minimumScope: "application",
        },
      },
      binding: {
        codec: "fal-json",
        version: 1,
        settingFields: {
          aspectRatio: "aspect_ratio",
          imageSize: "resolution",
          outputFormat: "output_format",
          seed: "seed",
        },
        conversions: [],
        endpointId: "google/nano-banana-2.1/edit",
        roleFields: {
          prompt: "prompt",
          references: "image_urls",
        },
        outputCountField: "num_images",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "google/nano-banana-2.1/edit",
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
          "Captured media facts; private mock codec conformance required before preview approval; production activation belongs to E",
      },
      evidence: [
        {
          id: "reference-limit-2026-10-31",
          kind: "provider-docs",
          sourceUrl: "https://fal.ai/models/google/nano-banana-2.1/edit",
          observedOn: "2026-10-31",
          sections: ["Multi-Image Fusion", "API Reference: Input"],
          facts: { maxReferences: 14 },
        },
        {
          id: "schema-2026-10-07",
          kind: "provider-schema",
          sourceUrl:
            "https://api.fal.ai/v1/models?endpoint_id=google/nano-banana-2.1/edit&expand=openapi-3.0",
          observedOn: "2026-10-07",
          responseSha256:
            "122a3c92e652f512e01ac69fa2094f156c51dc33e0bc7cbd612b292f462d7f0a",
          facts: {
            endpoint: "google/nano-banana-2.1/edit",
            maxReferences: null,
            maskSupported: false,
          },
        },
        {
          id: "captured-schema",
          kind: "application-source",
          paths: [
            "evidence:af11779e1e15fa92a210e590570e9d03f0890ec77240219d5ae52e5bb99498ac",
          ],
          facts: {
            unexposedInputs:
              "thinking_level, enable_web_search, safety_tolerance, system_prompt, limit_generations, video_url and pdf_url stay at the provider default or unsent; num_images is fixed at one",
          },
        },
      ],
    },
  ],
} satisfies HostedModelContract;
