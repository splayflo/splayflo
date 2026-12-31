import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const FLARE26_CONTRACT: HostedModelContract = {
  modelRef: "fal:openai/gpt-image-2.6/flare",
  display: {
    name: "GPT Image 2.6 Flare",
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
      contractId: "fal:openai/gpt-image-2.6/flare#image-generation",
      modelRef: "fal:openai/gpt-image-2.6/flare",
      operationId: "image-generation",
      revision: 1,
      fingerprint:
        "sha256:61589a93e0ff7434a93c2aeb8072e80ce69cf92c6655a90c6073af9b80568f20",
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
        imageSize: {
          type: "string",
          default: {
            kind: "value",
            value: "landscape_4_3",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: [
            "square_hd",
            "square",
            "portrait_4_3",
            "portrait_16_9",
            "landscape_4_3",
            "landscape_16_9",
            "auto",
          ],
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
        quality: {
          type: "string",
          default: {
            kind: "value",
            value: "high",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["auto", "low", "medium", "high", "xhigh", "max"],
        },
      },
      binding: {
        codec: "fal-json",
        version: 1,
        settingFields: {
          imageSize: "image_size",
          outputFormat: "output_format",
          quality: "quality",
        },
        conversions: [],
        endpointId: "openai/gpt-image-2.6/flare/text-to-image",
        roleFields: {
          prompt: "prompt",
        },
        outputCountField: "num_images",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "openai/gpt-image-2.6/flare/text-to-image",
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
          "Captured 2.6 fal schema; review and conformance required before approval",
      },
      evidence: [
        {
          id: "schema-2026-11-05",
          kind: "provider-schema",
          sourceUrl:
            "https://api.fal.ai/v1/models?endpoint_id=openai/gpt-image-2.6/flare/text-to-image&expand=openapi-3.0",
          observedOn: "2026-11-05",
          responseSha256:
            "7c8d7f667352d4cf045514cdc283067823ad4dcb5bc243cfe7487da881a20cce",
          facts: {
            endpoint: "openai/gpt-image-2.6/flare/text-to-image",
            maxReferences: null,
            maskSupported: false,
          },
        },
        {
          id: "captured-schema",
          kind: "application-source",
          paths: [
            "evidence:5500624d76ab7bccb7e4c2e7f985562bbce273018c58e91b230539275ba4d306",
          ],
          facts: {
            unexposedInputs:
              "reasoning_effort stays at the provider default; animated and vector output, masks and markup are not admitted",
          },
        },
      ],
    },
    {
      schemaVersion: 1,
      contractId: "fal:openai/gpt-image-2.6/flare#image-references",
      modelRef: "fal:openai/gpt-image-2.6/flare",
      operationId: "image-references",
      revision: 2,
      fingerprint:
        "sha256:5d2347f7442a25ad94c831bb0bbc38dc98c14ef669913ad7ee852252c138dde5",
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
            value: 16,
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
        imageSize: {
          type: "string",
          default: {
            kind: "value",
            value: "auto",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: [
            "square_hd",
            "square",
            "portrait_4_3",
            "portrait_16_9",
            "landscape_4_3",
            "landscape_16_9",
            "auto",
          ],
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
        quality: {
          type: "string",
          default: {
            kind: "value",
            value: "high",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["auto", "low", "medium", "high", "xhigh", "max"],
        },
      },
      binding: {
        codec: "fal-json",
        version: 1,
        settingFields: {
          imageSize: "image_size",
          outputFormat: "output_format",
          quality: "quality",
        },
        conversions: [],
        endpointId: "openai/gpt-image-2.6/flare/edit",
        roleFields: {
          prompt: "prompt",
          references: "image_urls",
        },
        outputCountField: "num_images",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "openai/gpt-image-2.6/flare/edit",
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
          "Captured 2.6 fal schema; review and conformance required before approval",
      },
      evidence: [
        {
          id: "schema-2026-11-05",
          kind: "provider-schema",
          sourceUrl:
            "https://api.fal.ai/v1/models?endpoint_id=openai/gpt-image-2.6/flare/edit&expand=openapi-3.0",
          observedOn: "2026-11-05",
          responseSha256:
            "15146da0e4d9dfab8e1d691fe819e0d9d902476e20d875b20f061182d6013821",
          facts: {
            endpoint: "openai/gpt-image-2.6/flare/edit",
            maxReferences: 16,
            maskSupported: true,
          },
        },
        {
          id: "captured-schema",
          kind: "application-source",
          paths: [
            "evidence:359055bef4da8c2860b2799565939306408bd810888ea3bb2177e70713369e42",
          ],
          facts: {
            unexposedInputs:
              "reasoning_effort stays at the provider default; animated and vector output, masks and markup are not admitted",
          },
        },
      ],
    },
  ],
} satisfies HostedModelContract;
