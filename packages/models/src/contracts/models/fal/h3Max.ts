import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const H3MAX_CONTRACT: HostedModelContract = {
  modelRef: "fal:minimax/h3-max",
  display: {
    name: "MiniMax H3 Max",
  },
  selectionPolicy: {
    outputs: [
      {
        modality: "video",
        defaultOperationId: "video-generation",
        imageOperationId: "video-frames",
        cameraOperationId: "video-camera",
      },
    ],
  },
  operations: [
    {
      schemaVersion: 1,
      contractId: "fal:minimax/h3-max#video-generation",
      modelRef: "fal:minimax/h3-max",
      operationId: "video-generation",
      revision: 2,
      fingerprint:
        "sha256:6f6d88dcb2e63df89faed7f09b892c08d9ea12f8fa16d5c23d98aa2f517c9043",
      profileRefs: [],
      selectionPolicy: {
        outputs: [
          {
            modality: "video",
            defaultOperationId: "video-generation",
            imageOperationId: "video-frames",
            cameraOperationId: "video-camera",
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
        promptExpansionMode: {
          type: "string",
          default: { kind: "value", value: "balanced" },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["disabled", "balanced", "quality"],
        },
        aspectRatio: {
          type: "string",
          default: {
            kind: "value",
            value: "16:9",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
        },
        resolution: {
          type: "string",
          default: {
            kind: "value",
            value: "768P",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["480P", "768P", "1080P"],
        },
        duration: {
          type: "number",
          default: {
            kind: "value",
            value: 5,
          },
          allowedOrigins: ["explicit", "operation-default", "generated"],
          minimum: 0.92,
          minimumScope: "provider",
          maximum: 15,
          maximumScope: "provider",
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
          promptExpansionMode: "prompt_expansion_mode",
          aspectRatio: "aspect_ratio",
          resolution: "resolution",
          duration: "duration",
          seed: "seed",
        },
        conversions: [],
        endpointId: "minimax/h3-max/text-to-video",
        roleFields: {
          prompt: "prompt",
        },
        durationFormat: "seconds",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "minimax/h3-max/text-to-video",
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
          "Captured media facts; private mock codec conformance required before preview approval; production activation belongs to E",
      },
      evidence: [
        {
          id: "schema-2026-11-10",
          kind: "provider-schema",
          sourceUrl:
            "https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=minimax/h3-max/text-to-video",
          observedOn: "2026-11-10",
          responseSha256:
            "bfa2a65553f651e216e1224904ac8766c424a5bfcfe207fc1c4fc10078a7b344",
          facts: {
            endpoint: "minimax/h3-max/text-to-video",
            maxReferences: null,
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
            applicationIntegerDurationChoices: true,
          },
        },
      ],
    },
    {
      schemaVersion: 1,
      contractId: "fal:minimax/h3-max#video-frames",
      modelRef: "fal:minimax/h3-max",
      operationId: "video-frames",
      revision: 3,
      fingerprint:
        "sha256:d2bdf5da3216a33ce1c0e1e78762614bcd6f2992f36db3f019eda0545d9c7528",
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
            cameraOperationId: "video-camera",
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
          minCount: 0,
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
        lastFrame: {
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
        promptExpansionMode: {
          type: "string",
          default: { kind: "value", value: "balanced" },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["disabled", "balanced", "quality"],
        },
        resolution: {
          type: "string",
          default: {
            kind: "value",
            value: "768P",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["480P", "768P", "1080P"],
        },
        duration: {
          type: "number",
          default: {
            kind: "value",
            value: 5,
          },
          allowedOrigins: ["explicit", "operation-default", "generated"],
          minimum: 0.92,
          minimumScope: "provider",
          maximum: 15,
          maximumScope: "provider",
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
          promptExpansionMode: "prompt_expansion_mode",
          resolution: "resolution",
          duration: "duration",
          seed: "seed",
        },
        conversions: [],
        endpointId: "minimax/h3-max/image-to-video",
        roleFields: {
          prompt: "prompt",
          firstFrame: "image_url",
          lastFrame: "end_image_url",
        },
        durationFormat: "seconds",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "minimax/h3-max/image-to-video",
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
          "Captured media facts; private mock codec conformance required before preview approval; production activation belongs to E",
      },
      evidence: [
        {
          id: "schema-2026-11-10",
          kind: "provider-schema",
          sourceUrl:
            "https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=minimax/h3-max/image-to-video",
          observedOn: "2026-11-10",
          responseSha256:
            "716a90acfd78a8d9cc490963699d91f02df0803a7e4514ec31060976cd4fa1aa",
          facts: {
            endpoint: "minimax/h3-max/image-to-video",
            maxReferences: null,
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
            applicationIntegerDurationChoices: true,
          },
        },
      ],
    },
    {
      schemaVersion: 1,
      contractId: "fal:minimax/h3-max#video-camera",
      modelRef: "fal:minimax/h3-max",
      operationId: "video-camera",
      revision: 3,
      fingerprint:
        "sha256:4f72718767e11b8f3605dcbb220708151dd47b3dafd6b34e52ce9e98ae8eb824",
      profileRefs: [
        {
          id: "camera-motion",
          revision: 1,
        },
      ],
      selectionPolicy: {
        outputs: [
          {
            modality: "video",
            defaultOperationId: "video-generation",
            imageOperationId: "video-frames",
            cameraOperationId: "video-camera",
          },
        ],
      },
      strategy: {
        id: "camera-motion",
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
        cameraPath: {
          datatype: "cameraPath",
          shape: "scalar",
          minCount: 1,
          maxCount: {
            kind: "known",
            value: 1,
          },
        },
      },
      textPolicy: {
        kind: "prompt",
        requirement: "optional",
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
        cameraPath: {
          minKeyframes: 2,
          maxKeyframes: 12,
          minTime: 0,
          maxTime: 1,
          minElevation: -90,
          maxElevation: 90,
          exclusiveMinDistance: 0,
          maxAzimuthTurns: 32,
          durationsSeconds: {
            kind: "known",
            value: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
          },
        },
        firstFrame: {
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
        promptExpansionMode: {
          type: "string",
          default: { kind: "value", value: "balanced" },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["disabled", "balanced", "quality"],
        },
        resolution: {
          type: "string",
          default: {
            kind: "value",
            value: "480P",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["480P", "768P", "1080P"],
        },
        duration: {
          type: "number",
          default: {
            kind: "value",
            value: 5,
          },
          allowedOrigins: ["explicit", "operation-default", "generated"],
          minimum: 0.92,
          minimumScope: "provider",
          maximum: 15,
          maximumScope: "provider",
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
          promptExpansionMode: "prompt_expansion_mode",
          resolution: "resolution",
          duration: "duration",
          seed: "seed",
        },
        conversions: [],
        endpointId: "minimax/h3-max/camera-controls",
        roleFields: {
          prompt: "prompt",
          firstFrame: "image_url",
          cameraPath: "camera_trajectory",
        },
        durationFormat: "seconds",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "minimax/h3-max/camera-controls",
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
          "Captured media facts; private mock codec conformance required before preview approval; production activation belongs to E",
      },
      evidence: [
        {
          id: "schema-2026-11-10",
          kind: "provider-schema",
          sourceUrl:
            "https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=minimax/h3-max/camera-controls",
          observedOn: "2026-11-10",
          responseSha256:
            "b02d4076e882abdb432bebc5b36c89f4eb61bf5dfa15748f4dfff0f6dd7bb9de",
          facts: {
            endpoint: "minimax/h3-max/camera-controls",
            maxReferences: null,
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
            applicationIntegerDurationChoices: true,
          },
        },
      ],
    },
  ],
} satisfies HostedModelContract;
