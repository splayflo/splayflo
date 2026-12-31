import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const GROKIMAGE_CONTRACT: HostedModelContract = {
  modelRef: "fal:xai/grok-imagine-image/v2.0",
  display: {
    name: "Grok Imagine Image 2.0",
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
      contractId: "fal:xai/grok-imagine-image/v2.0#image-generation",
      modelRef: "fal:xai/grok-imagine-image/v2.0",
      operationId: "image-generation",
      revision: 1,
      fingerprint:
        "sha256:9d1e333515981deab66d25fcd453b3b3c1fcea70c0ea61720928ad39bb3a1354",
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
        outputFormat: {
          type: "string",
          default: {
            kind: "value",
            value: "jpeg",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["jpeg", "png", "webp"],
        },
        quality: {
          type: "string",
          default: {
            kind: "value",
            value: "medium",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["low", "medium"],
        },
        aspectRatio: {
          type: "string",
          default: {
            kind: "value",
            value: "1:1",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: [
            "2:1",
            "20:9",
            "19.5:9",
            "16:9",
            "4:3",
            "3:2",
            "1:1",
            "2:3",
            "3:4",
            "9:16",
            "9:19.5",
            "9:20",
            "1:2",
          ],
        },
        resolution: {
          type: "string",
          default: {
            kind: "value",
            value: "1k",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["1k", "2k"],
        },
      },
      binding: {
        codec: "fal-json",
        version: 1,
        settingFields: {
          outputFormat: "output_format",
          quality: "quality",
          aspectRatio: "aspect_ratio",
          resolution: "resolution",
        },
        conversions: [],
        endpointId: "xai/grok-imagine-image/v2.0/text-to-image",
        roleFields: {
          prompt: "prompt",
        },
        outputCountField: "num_images",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "xai/grok-imagine-image/v2.0/text-to-image",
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
            "https://api.fal.ai/v1/models?endpoint_id=xai/grok-imagine-image/v2.0/text-to-image&expand=openapi-3.0",
          observedOn: "2026-10-03",
          responseSha256:
            "8c582cdf8831556dcb3b5179951e670a031649a06059b5911fa6505cb5bf220d",
          facts: {
            endpoint: "xai/grok-imagine-image/v2.0/text-to-image",
            maxReferences: 5,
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
      contractId: "fal:xai/grok-imagine-image/v2.0#image-references",
      modelRef: "fal:xai/grok-imagine-image/v2.0",
      operationId: "image-references",
      revision: 2,
      fingerprint:
        "sha256:0ea2f51ca826f32791f6985719dcb7b847569299bb37d2ec45d5ddd2ee843d46",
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
          minCount: 0,
          maxCount: {
            kind: "known",
            value: 5,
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
        outputFormat: {
          type: "string",
          default: {
            kind: "value",
            value: "jpeg",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["jpeg", "png", "webp"],
        },
        quality: {
          type: "string",
          default: {
            kind: "value",
            value: "medium",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["low", "medium"],
        },
        aspectRatio: {
          type: "string",
          default: {
            kind: "value",
            value: "auto",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: [
            "auto",
            "2:1",
            "20:9",
            "19.5:9",
            "16:9",
            "4:3",
            "3:2",
            "1:1",
            "2:3",
            "3:4",
            "9:16",
            "9:19.5",
            "9:20",
            "1:2",
          ],
        },
        resolution: {
          type: "string",
          default: {
            kind: "value",
            value: "1k",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["1k", "2k"],
        },
      },
      binding: {
        codec: "fal-json",
        version: 1,
        settingFields: {
          outputFormat: "output_format",
          quality: "quality",
          aspectRatio: "aspect_ratio",
          resolution: "resolution",
        },
        conversions: [],
        endpointId: "xai/grok-imagine-image/v2.0/edit",
        roleFields: {
          prompt: "prompt",
          references: "image_urls",
        },
        outputCountField: "num_images",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "xai/grok-imagine-image/v2.0/edit",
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
            "https://api.fal.ai/v1/models?endpoint_id=xai/grok-imagine-image/v2.0/edit&expand=openapi-3.0",
          observedOn: "2026-10-03",
          responseSha256:
            "8abce1923aa07a7b481513420432534734c9187ced15348ce996cde142757b20",
          facts: {
            endpoint: "xai/grok-imagine-image/v2.0/edit",
            maxReferences: 5,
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
