import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const FLUX3MAX_CONTRACT: HostedModelContract = {
  modelRef: "fal:blackforestlabs/flux-3-max",
  display: {
    name: "FLUX 3 Max",
  },
  selectionPolicy: {
    outputs: [
      {
        modality: "video",
        defaultOperationId: "video-generation",
        imageOperationId: "video-frames",
        keyframesOperationId: "video-keyframes",
      },
    ],
  },
  operations: [
    {
      schemaVersion: 1,
      contractId: "fal:blackforestlabs/flux-3-max#video-generation",
      modelRef: "fal:blackforestlabs/flux-3-max",
      operationId: "video-generation",
      revision: 1,
      fingerprint:
        "sha256:b9a06e6a2b8385124a0cf18110fb2a341c9813172b2c33c1eb122508c700e228",
      profileRefs: [],
      selectionPolicy: {
        outputs: [
          {
            modality: "video",
            defaultOperationId: "video-generation",
            imageOperationId: "video-frames",
            keyframesOperationId: "video-keyframes",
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
          values: ["auto", "21:9", "2:1", "16:9", "4:3", "1:1", "3:4", "9:16"],
        },
        resolution: {
          type: "string",
          default: {
            kind: "value",
            value: "720p",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["720p", "1080p"],
        },
        duration: {
          type: "integer",
          default: {
            kind: "value",
            value: 5,
          },
          allowedOrigins: ["explicit", "operation-default"],
          minimum: 5,
          minimumScope: "provider",
          maximum: 20,
          maximumScope: "provider",
        },
        generateAudio: {
          type: "boolean",
          default: {
            kind: "value",
            value: true,
          },
          allowedOrigins: ["explicit", "operation-default"],
        },
        reasoningLevel: {
          type: "string",
          default: {
            kind: "value",
            value: "high",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["low", "high"],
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
          reasoningLevel: "reasoning_level",
        },
        conversions: [],
        endpointId: "blackforestlabs/flux-3-max/text-to-video",
        roleFields: {
          prompt: "prompt",
        },
        durationFormat: "integer",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "blackforestlabs/flux-3-max/text-to-video",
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
          "Captured fal schema 2026-10-22; conformance case and grant in REVIEWED_CONTRACTS; no real provider run yet",
      },
      evidence: [
        {
          id: "schema-2026-10-22",
          kind: "provider-schema",
          sourceUrl:
            "https://api.fal.ai/v1/models?endpoint_id=blackforestlabs/flux-3-max/text-to-video&expand=openapi-3.0",
          observedOn: "2026-10-22",
          responseSha256:
            "9e7610931938ec3b9bd14886bf9585f6537caa941cb9a595a8dfa8399532f097",
          facts: {
            endpoint: "blackforestlabs/flux-3-max/text-to-video",
            maxReferences: null,
            maskSupported: false,
          },
        },
        {
          id: "captured-schema",
          kind: "application-source",
          paths: [
            "evidence:f436faad701e6f098eb7f4bc6885a74c5167e2ead0284c1c8f1f7e302e4c2519",
          ],
          facts: {
            durationEnum: "5-20 as integers",
            seedOffered: false,
          },
        },
      ],
    },
    {
      schemaVersion: 1,
      contractId: "fal:blackforestlabs/flux-3-max#video-frames",
      modelRef: "fal:blackforestlabs/flux-3-max",
      operationId: "video-frames",
      revision: 2,
      fingerprint:
        "sha256:708ff742860a8f4a061fb15a9ccd3e9e045e05113452acd4e5cba0ab256a2288",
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
            keyframesOperationId: "video-keyframes",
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
            value: "auto",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["auto", "21:9", "2:1", "16:9", "4:3", "1:1", "3:4", "9:16"],
        },
        resolution: {
          type: "string",
          default: {
            kind: "value",
            value: "720p",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["720p", "1080p"],
        },
        duration: {
          type: "integer",
          default: {
            kind: "value",
            value: 5,
          },
          allowedOrigins: ["explicit", "operation-default"],
          minimum: 5,
          minimumScope: "provider",
          maximum: 20,
          maximumScope: "provider",
        },
        generateAudio: {
          type: "boolean",
          default: {
            kind: "value",
            value: true,
          },
          allowedOrigins: ["explicit", "operation-default"],
        },
        reasoningLevel: {
          type: "string",
          default: {
            kind: "value",
            value: "high",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["low", "high"],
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
          reasoningLevel: "reasoning_level",
        },
        conversions: [],
        endpointId: "blackforestlabs/flux-3-max/image-to-video",
        roleFields: {
          prompt: "prompt",
          firstFrame: "image_url",
        },
        durationFormat: "integer",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "blackforestlabs/flux-3-max/image-to-video",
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
          "Captured fal schema 2026-10-22; conformance case and grant in REVIEWED_CONTRACTS; no real provider run yet",
      },
      evidence: [
        {
          id: "schema-2026-10-22",
          kind: "provider-schema",
          sourceUrl:
            "https://api.fal.ai/v1/models?endpoint_id=blackforestlabs/flux-3-max/image-to-video&expand=openapi-3.0",
          observedOn: "2026-10-22",
          responseSha256:
            "60e231a76aac7dc505f02f678b203e6a1ecfed5d830558d630a3572b77ca6702",
          facts: {
            endpoint: "blackforestlabs/flux-3-max/image-to-video",
            maxReferences: null,
            maskSupported: false,
          },
        },
        {
          id: "captured-schema",
          kind: "application-source",
          paths: [
            "evidence:9498c6abaef9f3ff5613dffb4277494b69c6844b02fa9d42d7c5e41e921945fd",
          ],
          facts: {
            durationEnum: "5-20 as integers",
            endImageUrl:
              "optional on the schema; not declared, two or more pictures go to keyframes",
            imageFormats:
              "PNG, JPEG or WebP; no byte or dimension limit published",
            seedOffered: false,
          },
        },
      ],
    },
    {
      schemaVersion: 1,
      contractId: "fal:blackforestlabs/flux-3-max#video-keyframes",
      modelRef: "fal:blackforestlabs/flux-3-max",
      operationId: "video-keyframes",
      revision: 2,
      fingerprint:
        "sha256:32d7813eff8b19143263ff0c2cde2964703b8e780c1af295311069e835f9135a",
      profileRefs: [],
      selectionPolicy: {
        outputs: [
          {
            modality: "video",
            defaultOperationId: "video-generation",
            imageOperationId: "video-frames",
            keyframesOperationId: "video-keyframes",
          },
        ],
      },
      strategy: {
        id: "keyframes",
        version: 1,
      },
      inputs: {
        keyframes: {
          datatype: "image",
          shape: "ordered-array",
          minCount: 2,
          maxCount: {
            kind: "known",
            value: 10,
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
        keyframes: {
          provider: {
            mimeTypes: {
              kind: "known",
              value: ["image/jpeg", "image/png", "image/webp"],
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
            value: "auto",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["auto", "21:9", "2:1", "16:9", "4:3", "1:1", "3:4", "9:16"],
        },
        resolution: {
          type: "string",
          default: {
            kind: "value",
            value: "720p",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["720p", "1080p"],
        },
        duration: {
          type: "integer",
          default: {
            kind: "value",
            value: 5,
          },
          allowedOrigins: ["explicit", "operation-default"],
          minimum: 5,
          minimumScope: "provider",
          maximum: 20,
          maximumScope: "provider",
        },
        generateAudio: {
          type: "boolean",
          default: {
            kind: "value",
            value: true,
          },
          allowedOrigins: ["explicit", "operation-default"],
        },
        reasoningLevel: {
          type: "string",
          default: {
            kind: "value",
            value: "high",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["low", "high"],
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
          reasoningLevel: "reasoning_level",
        },
        conversions: [],
        endpointId: "blackforestlabs/flux-3-max/keyframes-to-video",
        roleFields: {
          prompt: "prompt",
          keyframes: "keyframes",
        },
        durationFormat: "integer",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "blackforestlabs/flux-3-max/keyframes-to-video",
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
          "Captured fal schema 2026-10-22; conformance case and grant in REVIEWED_CONTRACTS; no real provider run yet",
      },
      evidence: [
        {
          id: "schema-2026-10-22",
          kind: "provider-schema",
          sourceUrl:
            "https://api.fal.ai/v1/models?endpoint_id=blackforestlabs/flux-3-max/keyframes-to-video&expand=openapi-3.0",
          observedOn: "2026-10-22",
          responseSha256:
            "22cc3cd7f390e68bb40529ed818908ccb69628a6537cecbd65732a7f975387fe",
          facts: {
            endpoint: "blackforestlabs/flux-3-max/keyframes-to-video",
            maxKeyframes: 10,
            keyframeFields: ["image_url", "frame_index"],
            frameIndex:
              "integer from 0, unique, at most duration * 24, frames of the 24 fps video",
            maskSupported: false,
          },
        },
        {
          id: "captured-schema",
          kind: "application-source",
          paths: [
            "evidence:4a85f2293adc1fe4c37431a8471bce35b180566ad88c10ca0f851304cb55429d",
          ],
          facts: {
            durationEnum: "5-20 as integers",
            minKeyframes:
              "the schema takes 1; the application sends 2 or more, one picture goes to image-to-video",
            imageFormats:
              "PNG, JPEG or WebP; no byte or dimension limit published",
            seedOffered: false,
          },
        },
      ],
    },
  ],
} satisfies HostedModelContract;
