import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const WAN30_CONTRACT: HostedModelContract = {
  modelRef: "fal:alibaba/wan-3.0",
  display: {
    name: "Wan 3.0",
  },
  selectionPolicy: {
    outputs: [
      {
        modality: "video",
        defaultOperationId: "video-frames",
        imageOperationId: "video-frames",
      },
    ],
  },
  operations: [
    {
      schemaVersion: 1,
      contractId: "fal:alibaba/wan-3.0#video-frames",
      modelRef: "fal:alibaba/wan-3.0",
      operationId: "video-frames",
      revision: 2,
      fingerprint:
        "sha256:19e5dde0184fc2097556c8716065770a73c5c6383b1e7e976f9a72f9b2c56e35",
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
            defaultOperationId: "video-frames",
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
        aspectRatio: {
          type: "string",
          default: {
            kind: "value",
            value: "adaptive",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16"],
        },
        resolution: {
          type: "string",
          default: {
            kind: "value",
            value: "1080p",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["480p", "720p", "1080p"],
        },
        duration: {
          type: "integer",
          default: {
            kind: "value",
            value: 5,
          },
          allowedOrigins: ["explicit", "operation-default", "generated"],
          minimum: 2,
          minimumScope: "provider",
          maximum: 30,
          maximumScope: "provider",
        },
        generateAudio: {
          type: "boolean",
          default: {
            kind: "provider-default",
          },
          allowedOrigins: ["explicit"],
        },
        seed: {
          type: "integer",
          default: {
            kind: "provider-default",
          },
          allowedOrigins: ["explicit", "generated"],
          minimum: 0,
          minimumScope: "provider",
          maximum: 2_147_483_647,
          maximumScope: "provider",
        },
      },
      binding: {
        codec: "fal-json",
        version: 1,
        settingFields: {
          aspectRatio: "aspect_ratio",
          resolution: "resolution",
          duration: "duration",
          generateAudio: "audio",
          seed: "seed",
        },
        conversions: [],
        endpointId: "alibaba/wan-3.0/image-to-video",
        roleFields: {
          prompt: "prompt",
          firstFrame: "start_image_url",
          lastFrame: "end_image_url",
        },
        durationFormat: "integer",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "alibaba/wan-3.0/image-to-video",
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
            "https://api.fal.ai/v1/models?endpoint_id=alibaba/wan-3.0/image-to-video&expand=openapi-3.0",
          observedOn: "2026-10-06",
          responseSha256:
            "055357ae925ee2a9540761bc8165711069875d1951a1a6067582c6242081fb02",
          facts: {
            endpoint: "alibaba/wan-3.0/image-to-video",
            maxReferences: null,
            maskSupported: false,
          },
        },
        {
          id: "captured-schema",
          kind: "application-source",
          paths: [
            "evidence:5d604bc288ba6344c4c8e977b0ad5e600f4cf128471e1efcaa47048603724500",
          ],
          facts: {
            framesOnly: "no text-to-video operation: a run needs a First frame",
            smartDurationNotOffered: true,
            promptExpansionLeftAtProviderDefault: true,
          },
        },
      ],
    },
  ],
} satisfies HostedModelContract;
