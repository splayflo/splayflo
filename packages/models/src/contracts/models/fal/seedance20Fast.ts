import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const SEEDANCE20FAST_CONTRACT: HostedModelContract = {
  modelRef: "fal:bytedance/seedance-2.0/fast",
  display: {
    name: "Seedance 2.0 Fast",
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
      contractId: "fal:bytedance/seedance-2.0/fast#video-generation",
      modelRef: "fal:bytedance/seedance-2.0/fast",
      operationId: "video-generation",
      revision: 1,
      fingerprint:
        "sha256:224e7d69f9530b22784ce63214fc662b29bc58d1d99e3f323273443a15a50724",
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
          values: ["480p", "720p"],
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
        endpointId: "bytedance/seedance-2.0/fast/text-to-video",
        roleFields: {
          prompt: "prompt",
        },
        durationFormat: "string",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "bytedance/seedance-2.0/fast/text-to-video",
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
            "https://api.fal.ai/v1/models?endpoint_id=bytedance/seedance-2.0/fast/text-to-video&expand=openapi-3.0",
          observedOn: "2026-10-06",
          responseSha256:
            "f63f9e295037bcfffece27ff44c301871e80bd247b0dddc9284adfc4932ff814",
          facts: {
            endpoint: "bytedance/seedance-2.0/fast/text-to-video",
            maxReferences: null,
            maskSupported: false,
          },
        },
        {
          id: "captured-schema",
          kind: "application-source",
          paths: [
            "evidence:cfe70b54c2f2559818be13e362a518c2e5af4d96c2ef8f6b96a5afd88fb38251",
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
      contractId: "fal:bytedance/seedance-2.0/fast#video-frames",
      modelRef: "fal:bytedance/seedance-2.0/fast",
      operationId: "video-frames",
      revision: 2,
      fingerprint:
        "sha256:4b0bdab5906ea1fb4afd17e5e921f818c21ccda800885225d0b24a3940bb3859",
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
          values: ["480p", "720p"],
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
        endpointId: "bytedance/seedance-2.0/fast/image-to-video",
        roleFields: {
          prompt: "prompt",
          firstFrame: "image_url",
          lastFrame: "end_image_url",
        },
        durationFormat: "string",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "bytedance/seedance-2.0/fast/image-to-video",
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
            "https://api.fal.ai/v1/models?endpoint_id=bytedance/seedance-2.0/fast/image-to-video&expand=openapi-3.0",
          observedOn: "2026-10-06",
          responseSha256:
            "a3d6f4bb43a3246653038dd1f874513eb3980a650ce04f0afb36e1030ac3ef3b",
          facts: {
            endpoint: "bytedance/seedance-2.0/fast/image-to-video",
            maxReferences: null,
            maskSupported: false,
          },
        },
        {
          id: "captured-schema",
          kind: "application-source",
          paths: [
            "evidence:751c415611cb51449652927bc2ae8c237ab1e8d4614c50b2df758c09f0108b41",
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
