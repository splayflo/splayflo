import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const SEEDANCE20US_CONTRACT: HostedModelContract = {
  modelRef: "fal:bytedance/seedance-2.0/us",
  display: {
    name: "Seedance 2.0 US",
  },
  selectionPolicy: {
    outputs: [
      {
        modality: "video",
        defaultOperationId: "video-generation",
        imageOperationId: "video-frames",
      },
    ],
  },
  operations: [
    {
      schemaVersion: 1,
      contractId: "fal:bytedance/seedance-2.0/us#video-generation",
      modelRef: "fal:bytedance/seedance-2.0/us",
      operationId: "video-generation",
      revision: 1,
      fingerprint:
        "sha256:07f09070dd304c1d5ddb303c5f430dc6ce312391c95366d53d070b9abe6cf8a5",
      profileRefs: [],
      selectionPolicy: {
        outputs: [
          {
            modality: "video",
            defaultOperationId: "video-generation",
            imageOperationId: "video-frames",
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
          values: ["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
        },
        resolution: {
          type: "string",
          default: {
            kind: "value",
            value: "720p",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["480p", "720p", "1080p", "4k"],
        },
        duration: {
          type: "integer",
          default: {
            kind: "value",
            value: 5,
          },
          allowedOrigins: ["explicit", "operation-default", "generated"],
          minimum: 4,
          minimumScope: "provider",
          maximum: 15,
          maximumScope: "provider",
        },
        generateAudio: {
          type: "boolean",
          default: {
            kind: "provider-default",
          },
          allowedOrigins: ["explicit"],
        },
      },
      binding: {
        codec: "fal-json",
        version: 1,
        settingFields: {
          aspectRatio: "aspect_ratio",
          resolution: "resolution",
          duration: "duration",
          generateAudio: "generate_audio",
        },
        conversions: [],
        endpointId: "bytedance/seedance-2.0/us/text-to-video",
        roleFields: {
          prompt: "prompt",
        },
        durationFormat: "string",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "bytedance/seedance-2.0/us/text-to-video",
      },
      output: {
        datatype: "video",
        decoder: {
          id: "video-url",
          version: 1,
        },
      },
      approval: {
        state: "candidate",
        reason:
          "Captured fal schema 2026-10-06; conformance case and grant in REVIEWED_CONTRACTS; no real provider run yet",
      },
      evidence: [
        {
          id: "schema-2026-10-06",
          kind: "provider-schema",
          sourceUrl:
            "https://api.fal.ai/v1/models?endpoint_id=bytedance/seedance-2.0/us/text-to-video&expand=openapi-3.0",
          observedOn: "2026-10-06",
          responseSha256:
            "7df22b47dcc03b57fd554b15e6c8aaa54ddf600052179e36a27cf6e80da8e233",
          facts: {
            endpoint: "bytedance/seedance-2.0/us/text-to-video",
            maxReferences: null,
            maskSupported: false,
          },
        },
        {
          id: "captured-schema",
          kind: "application-source",
          paths: [
            "evidence:3b14cfe9b7490abf7ae82e5f6ff454564acc7b5ab7731059b779a974e55a86f7",
          ],
          facts: {
            durationEnum: "auto or 4-15 as strings; auto is not offered",
            applicationIntegerDurationChoices: true,
          },
        },
      ],
    },
    {
      schemaVersion: 1,
      contractId: "fal:bytedance/seedance-2.0/us#video-frames",
      modelRef: "fal:bytedance/seedance-2.0/us",
      operationId: "video-frames",
      revision: 2,
      fingerprint:
        "sha256:8854ce85ac933e6095ddab3733d46f5ee605868cc5ce4dfb14567578135fd7b9",
      profileRefs: [
        {
          id: "boundary-frames",
          revision: 1,
        },
      ],
      selectionPolicy: {
        outputs: [
          {
            modality: "video",
            defaultOperationId: "video-generation",
            imageOperationId: "video-frames",
          },
        ],
      },
      strategy: {
        id: "boundary-frames",
        version: 1,
      },
      inputs: {
        firstFrame: {
          datatype: "image",
          shape: "scalar",
          minCount: 1,
          maxCount: {
            kind: "known",
            value: 1,
          },
        },
        lastFrame: {
          datatype: "image",
          shape: "scalar",
          minCount: 0,
          maxCount: {
            kind: "known",
            value: 1,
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
        firstFrame: {
          provider: {
            mimeTypes: {
              kind: "known",
              value: ["image/jpeg", "image/png", "image/webp"],
            },
            maxBytes: {
              kind: "known",
              value: 30_000_000,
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
        lastFrame: {
          provider: {
            mimeTypes: {
              kind: "known",
              value: ["image/jpeg", "image/png", "image/webp"],
            },
            maxBytes: {
              kind: "known",
              value: 30_000_000,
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
          values: ["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
        },
        resolution: {
          type: "string",
          default: {
            kind: "value",
            value: "720p",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["480p", "720p", "1080p", "4k"],
        },
        duration: {
          type: "integer",
          default: {
            kind: "value",
            value: 5,
          },
          allowedOrigins: ["explicit", "operation-default", "generated"],
          minimum: 4,
          minimumScope: "provider",
          maximum: 15,
          maximumScope: "provider",
        },
        generateAudio: {
          type: "boolean",
          default: {
            kind: "provider-default",
          },
          allowedOrigins: ["explicit"],
        },
      },
      binding: {
        codec: "fal-json",
        version: 1,
        settingFields: {
          aspectRatio: "aspect_ratio",
          resolution: "resolution",
          duration: "duration",
          generateAudio: "generate_audio",
        },
        conversions: [],
        endpointId: "bytedance/seedance-2.0/us/image-to-video",
        roleFields: {
          prompt: "prompt",
          firstFrame: "image_url",
          lastFrame: "end_image_url",
        },
        durationFormat: "string",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "bytedance/seedance-2.0/us/image-to-video",
      },
      output: {
        datatype: "video",
        decoder: {
          id: "video-url",
          version: 1,
        },
      },
      approval: {
        state: "candidate",
        reason:
          "Captured fal schema 2026-10-06; conformance case and grant in REVIEWED_CONTRACTS; no real provider run yet",
      },
      evidence: [
        {
          id: "schema-2026-10-06",
          kind: "provider-schema",
          sourceUrl:
            "https://api.fal.ai/v1/models?endpoint_id=bytedance/seedance-2.0/us/image-to-video&expand=openapi-3.0",
          observedOn: "2026-10-06",
          responseSha256:
            "f12634a2cd43fc3c61933410b26b5e0d0ebfe9fc3ae92bc0ea0b12008a926684",
          facts: {
            endpoint: "bytedance/seedance-2.0/us/image-to-video",
            maxReferences: null,
            maskSupported: false,
          },
        },
        {
          id: "captured-schema",
          kind: "application-source",
          paths: [
            "evidence:efb527e99a2c1efee471f776195a8d2b856da7a2ad3b626c9099aad42fcbb269",
          ],
          facts: {
            durationEnum: "auto or 4-15 as strings; auto is not offered",
            applicationIntegerDurationChoices: true,
          },
        },
      ],
    },
  ],
} satisfies HostedModelContract;
