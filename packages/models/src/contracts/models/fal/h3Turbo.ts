import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const H3TURBO_CONTRACT: HostedModelContract = {
  modelRef: "fal:minimax/h3-max-turbo",
  display: {
    name: "MiniMax H3 Max Turbo",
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
      contractId: "fal:minimax/h3-max-turbo#video-generation",
      modelRef: "fal:minimax/h3-max-turbo",
      operationId: "video-generation",
      revision: 2,
      fingerprint:
        "sha256:d6deaec71abd500a15f538721f13ae0e69bdbb8a04074361da6418ca30a1045b",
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
        endpointId: "minimax/h3-max-turbo/text-to-video",
        roleFields: {
          prompt: "prompt",
        },
        durationFormat: "seconds",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "minimax/h3-max-turbo/text-to-video",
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
            "https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=minimax/h3-max-turbo/text-to-video",
          observedOn: "2026-11-10",
          responseSha256:
            "58b8c99990a1d715ea56db8b645672d11ce1b3d82e2808534363d9bd452c1d4f",
          facts: {
            endpoint: "minimax/h3-max-turbo/text-to-video",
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
      contractId: "fal:minimax/h3-max-turbo#video-frames",
      modelRef: "fal:minimax/h3-max-turbo",
      operationId: "video-frames",
      revision: 3,
      fingerprint:
        "sha256:965beba75011b43029da796dfeb3af2d5e368856825a7b033a38c0dc2aa2d8c9",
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
        endpointId: "minimax/h3-max-turbo/image-to-video",
        roleFields: {
          prompt: "prompt",
          firstFrame: "image_url",
          lastFrame: "end_image_url",
        },
        durationFormat: "seconds",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "minimax/h3-max-turbo/image-to-video",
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
            "https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=minimax/h3-max-turbo/image-to-video",
          observedOn: "2026-11-10",
          responseSha256:
            "8e068f78ce187feb0ada53d14e3e09d41eb2c52d20114a6a21b433ed19f91554",
          facts: {
            endpoint: "minimax/h3-max-turbo/image-to-video",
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
