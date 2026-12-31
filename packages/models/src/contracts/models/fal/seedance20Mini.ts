import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const SEEDANCE20MINI_CONTRACT: HostedModelContract = {
  modelRef: "fal:bytedance/seedance-2.0/mini",
  display: {
    name: "Seedance 2.0 Mini",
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
      contractId: "fal:bytedance/seedance-2.0/mini#video-generation",
      modelRef: "fal:bytedance/seedance-2.0/mini",
      operationId: "video-generation",
      revision: 1,
      fingerprint:
        "sha256:b65297276a917dd070a957dd062607f4c1e68ad9d32f49302f81289935f2cbe3",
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
        endpointId: "bytedance/seedance-2.0/mini/text-to-video",
        roleFields: {
          prompt: "prompt",
        },
        durationFormat: "string",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "bytedance/seedance-2.0/mini/text-to-video",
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
            "https://api.fal.ai/v1/models?endpoint_id=bytedance/seedance-2.0/mini/text-to-video&expand=openapi-3.0",
          observedOn: "2026-10-06",
          responseSha256:
            "61f27b12b3d13372cdcdb60c05511b53a33af6d3d3e511078f222fe1e04849a6",
          facts: {
            endpoint: "bytedance/seedance-2.0/mini/text-to-video",
            maxReferences: null,
            maskSupported: false,
          },
        },
        {
          id: "captured-schema",
          kind: "application-source",
          paths: [
            "evidence:fcfc53e88a2260af626bf21aa5f2abe902f0af0e6ed73fbc02599f78c7ca15c6",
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
      contractId: "fal:bytedance/seedance-2.0/mini#video-frames",
      modelRef: "fal:bytedance/seedance-2.0/mini",
      operationId: "video-frames",
      revision: 2,
      fingerprint:
        "sha256:5707a886672ead1a868d4e8aadab095658eece6b3438c76009feec2cda4665e5",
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
        endpointId: "bytedance/seedance-2.0/mini/image-to-video",
        roleFields: {
          prompt: "prompt",
          firstFrame: "image_url",
          lastFrame: "end_image_url",
        },
        durationFormat: "string",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "bytedance/seedance-2.0/mini/image-to-video",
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
            "https://api.fal.ai/v1/models?endpoint_id=bytedance/seedance-2.0/mini/image-to-video&expand=openapi-3.0",
          observedOn: "2026-10-06",
          responseSha256:
            "a8169d3c3b20b0b05d68fcbcb9a490acc90ffe4f2d9256cd5765a299a155851e",
          facts: {
            endpoint: "bytedance/seedance-2.0/mini/image-to-video",
            maxReferences: null,
            maskSupported: false,
          },
        },
        {
          id: "captured-schema",
          kind: "application-source",
          paths: [
            "evidence:3abccc5f911bd210bdd84d51e98fcb7343a0f804850fe8a95cc057617e2c933b",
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
