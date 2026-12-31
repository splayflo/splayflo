import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const FLARE_CONTRACT: HostedModelContract = {
  modelRef: "fal:openai/gpt-image-2.5/flare",
  display: {
    name: "GPT Image 2.5 Flare",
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
      contractId: "fal:openai/gpt-image-2.5/flare#image-generation",
      modelRef: "fal:openai/gpt-image-2.5/flare",
      operationId: "image-generation",
      revision: 1,
      fingerprint:
        "sha256:ec8ce0210d28e7c777cddebd081bd64ad507db6794259bf2c55ac388ebfeada9",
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
        endpointId: "openai/gpt-image-2.5/flare/text-to-image",
        roleFields: {
          prompt: "prompt",
        },
        outputCountField: "num_images",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "openai/gpt-image-2.5/flare/text-to-image",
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
          id: "schema-2026-10-03",
          kind: "provider-schema",
          sourceUrl:
            "https://api.fal.ai/v1/models?endpoint_id=openai/gpt-image-2.5/flare/text-to-image&expand=openapi-3.0",
          observedOn: "2026-10-03",
          responseSha256:
            "df0a24a09d34a8fd191aa683980c86101a4b38130ff499d7ef449ebd17a3c3f6",
          facts: {
            endpoint: "openai/gpt-image-2.5/flare/text-to-image",
            maxReferences: 16,
            maskSupported: false,
          },
        },
        {
          id: "reviewed-media-facts",
          kind: "application-source",
          paths: [
            "evidence:a98d3535660a6569443cb86a45203f049b00e0a76291a74247a6d8d372127a74",
            "evidence:997a905b75bb85f3df8d4b3a78347b334be2c95c6e0f4674b9f338428526f0a6",
          ],
          facts: {
            hostMaxReferences: null,
            applicationIntegerDurationChoices: null,
          },
        },
      ],
    },
    {
      schemaVersion: 1,
      contractId: "fal:openai/gpt-image-2.5/flare#image-references",
      modelRef: "fal:openai/gpt-image-2.5/flare",
      operationId: "image-references",
      revision: 2,
      fingerprint:
        "sha256:34831522dde111aad3254aea4180742fe3b4072e763b6ec2cf42bd89261abcc4",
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
        endpointId: "openai/gpt-image-2.5/flare/edit",
        roleFields: {
          prompt: "prompt",
          references: "image_urls",
        },
        outputCountField: "num_images",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "openai/gpt-image-2.5/flare/edit",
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
          id: "schema-2026-10-03",
          kind: "provider-schema",
          sourceUrl:
            "https://api.fal.ai/v1/models?endpoint_id=openai/gpt-image-2.5/flare/edit&expand=openapi-3.0",
          observedOn: "2026-10-03",
          responseSha256:
            "3efb390048b894998a13898c6ce7d41e1d84b16a3a5d0fb03ce168dd0b28db03",
          facts: {
            endpoint: "openai/gpt-image-2.5/flare/edit",
            maxReferences: 16,
            maskSupported: false,
          },
        },
        {
          id: "reviewed-media-facts",
          kind: "application-source",
          paths: [
            "evidence:a98d3535660a6569443cb86a45203f049b00e0a76291a74247a6d8d372127a74",
            "evidence:997a905b75bb85f3df8d4b3a78347b334be2c95c6e0f4674b9f338428526f0a6",
          ],
          facts: {
            hostMaxReferences: null,
            applicationIntegerDurationChoices: null,
          },
        },
      ],
    },
  ],
} satisfies HostedModelContract;
