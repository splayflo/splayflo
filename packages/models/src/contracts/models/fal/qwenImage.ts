import { MAX_IMAGE_REQUEST_BYTES } from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const QWENIMAGE_CONTRACT: HostedModelContract = {
  modelRef: "fal:alibaba/qwen-image-3",
  display: {
    name: "Qwen Image 3",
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
      contractId: "fal:alibaba/qwen-image-3#image-generation",
      modelRef: "fal:alibaba/qwen-image-3",
      operationId: "image-generation",
      revision: 1,
      fingerprint:
        "sha256:f72c0c60148f3d89f3e01f780afe4eed986b3181fa4ec1f6791548f2dda86f14",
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
            value: "square_hd",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: [
            "square_hd",
            "square",
            "portrait_4_3",
            "portrait_16_9",
            "landscape_4_3",
            "landscape_16_9",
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
          imageSize: "image_size",
          outputFormat: "output_format",
          seed: "seed",
        },
        conversions: [],
        endpointId: "alibaba/qwen-image-3/text-to-image",
        roleFields: {
          prompt: "prompt",
        },
        outputCountField: "num_images",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "alibaba/qwen-image-3/text-to-image",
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
            "https://api.fal.ai/v1/models?endpoint_id=alibaba/qwen-image-3/text-to-image&expand=openapi-3.0",
          observedOn: "2026-10-03",
          responseSha256:
            "edb568705c5b05f1bcba76f4eec249a63937b43d5dd803e64ee459383f1b8b99",
          facts: {
            endpoint: "alibaba/qwen-image-3/text-to-image",
            maxReferences: 3,
            maskSupported: false,
            providerByteUnit: "10 MB prose; binary unit unknown",
            applicationMaxBytes: 10_000_000,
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
      contractId: "fal:alibaba/qwen-image-3#image-references",
      modelRef: "fal:alibaba/qwen-image-3",
      operationId: "image-references",
      revision: 2,
      fingerprint:
        "sha256:4aba87ba36dcde7a3c96bf61c7dbf0358ee833cc59d2ed8eeab2ba56d9b66d43",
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
            value: 3,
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
              kind: "known",
              value: ["image/jpeg", "image/png", "image/webp"],
            },
            maxBytes: {
              kind: "unknown",
            },
            rawDimensions: {
              kind: "known",
              value: {
                minWidth: 384,
                maxWidth: 2048,
                minHeight: 384,
                maxHeight: 2048,
              },
            },
            alpha: "forbidden",
          },
          application: {
            mimeTypes: {
              kind: "known",
              value: ["image/jpeg", "image/png", "image/webp"],
            },
            maxBytes: {
              kind: "known",
              value: 10_000_000,
            },
          },
        },
      },
      settings: {
        imageSize: {
          type: "string",
          default: {
            kind: "provider-default",
          },
          allowedOrigins: ["explicit"],
          values: [
            "square_hd",
            "square",
            "portrait_4_3",
            "portrait_16_9",
            "landscape_4_3",
            "landscape_16_9",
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
          imageSize: "image_size",
          outputFormat: "output_format",
          seed: "seed",
        },
        conversions: [],
        endpointId: "alibaba/qwen-image-3/edit",
        roleFields: {
          prompt: "prompt",
          references: "image_urls",
        },
        outputCountField: "num_images",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "alibaba/qwen-image-3/edit",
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
            "https://api.fal.ai/v1/models?endpoint_id=alibaba/qwen-image-3/edit&expand=openapi-3.0",
          observedOn: "2026-10-03",
          responseSha256:
            "30300b019146bb6b27c1190598d782586add704fb00942f95d18b2ac52c4520e",
          facts: {
            endpoint: "alibaba/qwen-image-3/edit",
            maxReferences: 3,
            maskSupported: false,
            providerByteUnit: "10 MB prose; binary unit unknown",
            applicationMaxBytes: 10_000_000,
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
