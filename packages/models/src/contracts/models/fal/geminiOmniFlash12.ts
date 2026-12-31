import { MAX_INPUT_IMAGE_BYTES } from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

const MODEL_REF = "fal:google/gemini-omni-flash/v1.2";
const ENDPOINT = "google/gemini-omni-flash/v1.2/reference-to-video";
const POLICY = {
  outputs: [{ modality: "video", defaultOperationId: "video-references" }],
} satisfies HostedModelContract["selectionPolicy"];

export const GEMINI_OMNI_FLASH_12_CONTRACT: HostedModelContract = {
  modelRef: MODEL_REF,
  display: {
    name: "Gemini Omni Flash 1.2 Reference to Video",
    vendor: "google",
  },
  selectionPolicy: POLICY,
  operations: [
    {
      schemaVersion: 1,
      contractId: `${MODEL_REF}#video-references`,
      modelRef: MODEL_REF,
      operationId: "video-references",
      revision: 2,
      fingerprint:
        "sha256:2b495e6f4443ad88d205c97a004e16704ddf3454eaa6b78adc1e221694ccf5c0",
      profileRefs: [],
      selectionPolicy: POLICY,
      strategy: { id: "reference-video", version: 1 },
      inputs: {
        references: {
          datatype: "image",
          shape: "ordered-array",
          minCount: 0,
          maxCount: { kind: "known", value: 10 },
        },
        referenceVideos: {
          datatype: "video",
          shape: "ordered-array",
          minCount: 0,
          maxCount: { kind: "known", value: 3 },
        },
      },
      textPolicy: {
        kind: "prompt",
        requirement: "required",
        context: "prepend",
        composerVersion: 1,
        maxLength: 20_000,
        blank: "omit",
      },
      constraints: {
        request: {
          scope: "application",
          maxBytes: { kind: "known", value: 67_108_864 },
        },
        references: {
          provider: {},
          application: {
            mimeTypes: {
              kind: "known",
              value: ["image/jpeg", "image/png", "image/webp"],
            },
            maxBytes: { kind: "known", value: MAX_INPUT_IMAGE_BYTES },
          },
        },
        referenceVideos: {
          provider: { maxDurationMs: { kind: "known", value: 15_000 } },
          application: {
            mimeTypes: { kind: "known", value: ["video/mp4"] },
            maxBytes: { kind: "known", value: 62_914_560 },
          },
        },
      },
      settings: {
        aspectRatio: {
          type: "string",
          default: { kind: "value", value: "16:9" },
          values: ["16:9", "9:16"],
          allowedOrigins: ["explicit", "operation-default"],
        },
        resolution: {
          type: "string",
          default: { kind: "value", value: "720p" },
          values: ["360p", "720p", "1080p", "4k"],
          allowedOrigins: ["explicit", "operation-default"],
        },
        duration: {
          type: "integer",
          default: { kind: "value", value: 8 },
          minimum: 3,
          minimumScope: "provider",
          maximum: 15,
          maximumScope: "provider",
          allowedOrigins: ["explicit", "operation-default"],
        },
      },
      binding: {
        codec: "fal-json",
        version: 1,
        endpointId: ENDPOINT,
        durationFormat: "integer",
        roleFields: {
          prompt: "prompt",
          references: "image_urls",
          referenceVideos: "reference_video_urls",
        },
        settingFields: {
          aspectRatio: "aspect_ratio",
          resolution: "resolution",
          duration: "duration",
        },
        conversions: [],
      },
      routePolicy: { kind: "exact-endpoint", endpointId: ENDPOINT },
      output: { datatype: "video", decoder: { id: "video-url", version: 1 } },
      approval: {
        state: "candidate",
        reason: "Exact fal schema captured November 7, 2026.",
      },
      evidence: [
        {
          id: "fal-openapi",
          kind: "provider-schema",
          sourceUrl: `https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=${ENDPOINT}`,
          observedOn: "2026-11-07",
          responseSha256:
            "029edaf5fa49618833ae29a358adb3db5e792aae816514b8e344e2e0ed968467",
          facts: {
            endpoint: ENDPOINT,
            maxReferenceImages: 10,
            maxReferenceVideos: 3,
            maxClipSeconds: 15,
            maxPromptLength: 20_000,
          },
        },
        {
          id: "google-reference-limits",
          kind: "provider-docs",
          sourceUrl: "https://ai.google.dev/gemini-api/docs/omni#limitations",
          observedOn: "2026-11-07",
          sections: ["Limitations"],
          facts: {
            maxReferenceImages: 6,
            maxClipSeconds: 3,
            maxVideosForOutputOver10Seconds: 1,
          },
        },
        {
          id: "fal-pricing",
          kind: "provider-docs",
          sourceUrl: `https://fal.ai/models/${ENDPOINT}`,
          observedOn: "2026-11-07",
          sections: ["Pricing"],
          facts: {
            usdPerOutputSecond: {
              "360p": 0.0273,
              "720p": 0.0819,
              "1080p": 0.1229,
              "4k": 0.2457,
            },
            nativeAudioIncluded: true,
            referenceInputsBilled: false,
          },
        },
        {
          id: "application",
          kind: "application-source",
          paths: [
            "packages/models/src/contracts/routing/routeMessageContent.ts",
            "apps/server/src/domains/muse/constants.ts",
            "packages/wire/src/constants.ts",
          ],
          facts: { minimumIncludedReferences: 1 },
        },
      ],
    },
  ],
};
