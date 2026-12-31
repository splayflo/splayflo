import type { HostedModelContract } from "@splayflo/models/contracts/types";

const ENDPOINT = "fal-ai/bytedance-upscaler/upscale/video";

/** The candidate record; `REVIEWED_CONTRACTS` grants an approved copy. */
export const BYTEDANCE_UPSCALER_CONTRACT: HostedModelContract = {
  modelRef: "fal:fal-ai/bytedance-upscaler/upscale/video",
  display: { name: "ByteDance Upscaler", vendor: "bytedance" },
  node: "videoUpscale",
  selectionPolicy: {
    outputs: [{ modality: "video", defaultOperationId: "upscale" }],
  },
  operations: [
    {
      schemaVersion: 1,
      contractId: "fal:fal-ai/bytedance-upscaler/upscale/video#upscale",
      modelRef: "fal:fal-ai/bytedance-upscaler/upscale/video",
      operationId: "upscale",
      revision: 1,
      fingerprint:
        "sha256:ae585c0f9e1c2ca3a9a70a3e4a1ff8e350694887d5f154c101cce6dff2f6a700",
      profileRefs: [],
      selectionPolicy: {
        outputs: [{ modality: "video", defaultOperationId: "upscale" }],
      },
      strategy: { id: "single-video", version: 1 },
      inputs: {
        sourceVideo: {
          datatype: "video",
          shape: "scalar",
          minCount: 1,
          maxCount: { kind: "known", value: 1 },
        },
      },
      textPolicy: { kind: "none" },
      constraints: {
        sourceVideo: {
          provider: {
            mimeTypes: { kind: "unknown" },
            maxBytes: { kind: "unknown" },
          },
          application: {
            mimeTypes: { kind: "known", value: ["video/mp4"] },
            maxBytes: { kind: "known", value: 62_914_560 },
          },
        },
        request: {
          scope: "application",
          maxBytes: { kind: "known", value: 67_108_864 },
        },
      },
      // Sets are listed sorted, as decoding sorts them.
      settings: {
        bitDepth: {
          type: "integer",
          values: [8, 10, 12],
          default: { kind: "value", value: 8 },
          allowedOrigins: ["explicit", "operation-default"],
        },
        enhancementPreset: {
          type: "string",
          values: ["aigc", "general", "old_film", "short_series", "ugc"],
          default: { kind: "value", value: "general" },
          allowedOrigins: ["explicit", "operation-default"],
        },
        enhancementTier: {
          type: "string",
          values: ["fast", "pro", "standard"],
          default: { kind: "value", value: "standard" },
          allowedOrigins: ["explicit", "operation-default"],
        },
        fidelity: {
          type: "string",
          values: ["high", "medium"],
          default: { kind: "value", value: "high" },
          allowedOrigins: ["explicit", "operation-default"],
        },
        // Sent only when the person picks Scale: fal lets it override the
        // resolution, and the node never sends both.
        scaleRatio: {
          type: "number",
          minimum: 1.1,
          maximum: 10,
          minimumScope: "provider",
          maximumScope: "provider",
          default: { kind: "provider-default" },
          allowedOrigins: ["explicit"],
        },
        targetFps: {
          type: "number",
          minimum: 24,
          maximum: 120,
          minimumScope: "provider",
          maximumScope: "provider",
          default: { kind: "value", value: 30 },
          allowedOrigins: ["explicit", "operation-default"],
        },
        // fal's default is 1080p, but a value default would be filled in at
        // admission and sent beside a Scale ratio. The node sends it itself.
        targetResolution: {
          type: "string",
          values: ["1080p", "2k", "4k", "6k", "8k"],
          default: { kind: "provider-default" },
          allowedOrigins: ["explicit"],
        },
      },
      binding: {
        codec: "fal-json",
        version: 1,
        endpointId: ENDPOINT,
        roleFields: { sourceVideo: "video_url" },
        settingFields: {
          bitDepth: "bit_depth",
          enhancementPreset: "enhancement_preset",
          enhancementTier: "enhancement_tier",
          fidelity: "fidelity",
          scaleRatio: "scale_ratio",
          targetFps: "target_fps",
          targetResolution: "target_resolution",
        },
        conversions: [],
      },
      routePolicy: { kind: "exact-endpoint", endpointId: ENDPOINT },
      output: { datatype: "video", decoder: { id: "video-url", version: 1 } },
      approval: {
        state: "candidate",
        reason:
          "Captured fal schema 2026-10-12 and fal's pricing page; conformance case and grant in REVIEWED_CONTRACTS; no real provider run yet",
      },
      evidence: [
        {
          id: "schema-2026-10-12",
          kind: "provider-schema",
          sourceUrl:
            "https://api.fal.ai/v1/models?endpoint_id=fal-ai%2Fbytedance-upscaler%2Fupscale%2Fvideo&expand=openapi-3.0",
          observedOn: "2026-10-12",
          responseSha256:
            "4dcde26a87586f12c131c82898aa22759c2932067dc5367220b83080e28a7e47",
          facts: {
            endpoint: ENDPOINT,
            inputRequired: ["video_url"],
            inputPropertyNames: [
              "bit_depth",
              "enhancement_preset",
              "enhancement_tier",
              "fidelity",
              "scale_ratio",
              "target_fps",
              "target_resolution",
              "video_url",
            ],
            targetResolutionDefault: "1080p",
            scaleRatioOverridesTargetResolution: true,
            scaleRatioMaxOutputPixels: 8_294_400,
            bitDepthAbove8NeedsPro: true,
            proPriceMultiplier: 10,
            outputRequired: ["video", "duration"],
            outputVideoField: "video",
            providerVideoLimitsPublished: false,
          },
        },
        {
          id: "pricing-2026-10-12",
          kind: "provider-docs",
          sourceUrl: `https://fal.ai/models/${ENDPOINT}`,
          observedOn: "2026-10-12",
          sections: ["Pricing"],
          facts: {
            usdPerOutputSecondAt30Fps: {
              "1080p": 0.0072,
              "2k": 0.0144,
              "4k": 0.0288,
            },
            fps60Multiplier: 2,
            proMultiplier: 10,
            otherRatesPublished: false,
            acceptedFileTypes: ["mp4", "mov", "webm", "m4v", "gif"],
          },
        },
        {
          id: "application-video-input-policy-v1",
          kind: "application-source",
          paths: [
            "apps/server/src/domains/muse/constants.ts",
            "packages/wire/src/constants.ts",
          ],
          facts: {
            maxInputVideoBytes: 62_914_560,
            maxRequestBytes: 67_108_864,
            allowedMimes: ["video/mp4"],
          },
        },
      ],
    },
  ],
};
