import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const ANTHROPIC_FABLE51_TEXT: HostedModelContract = {
  modelRef: "anthropic:claude-fable-5-1",
  display: {
    name: "Claude Fable 5.1",
    vendor: "anthropic",
  },
  selectionPolicy: {
    outputs: [
      {
        modality: "text",
        defaultOperationId: "text-generation",
        imageOperationId: "text-generation",
      },
    ],
  },
  operations: [
    {
      schemaVersion: 1,
      contractId: "anthropic:claude-fable-5-1#text-generation",
      modelRef: "anthropic:claude-fable-5-1",
      operationId: "text-generation",
      revision: 3,
      profileRefs: [],
      selectionPolicy: {
        outputs: [
          {
            modality: "text",
            defaultOperationId: "text-generation",
            imageOperationId: "text-generation",
          },
        ],
      },
      strategy: {
        id: "message-content",
        version: 1,
      },
      inputs: {
        messageImages: {
          datatype: "image",
          shape: "ordered-array",
          minCount: 0,
          maxCount: {
            kind: "known",
            value: 600,
          },
        },
      },
      textPolicy: {
        kind: "messages",
        userText: "optional",
        context: "system-message",
      },
      constraints: {
        request: {
          scope: "application",
          maxBytes: {
            kind: "known",
            value: MAX_IMAGE_REQUEST_BYTES,
          },
        },
        messageImages: {
          provider: {
            mimeTypes: {
              kind: "known",
              value: ["image/jpeg", "image/png", "image/gif", "image/webp"],
            },
            // 10 MB base64-encoded per image, read as decimal megabytes:
            // 10,000,000 base64 characters carry 7,500,000 raw bytes.
            maxBytes: {
              kind: "known",
              value: 7_500_000,
            },
            rawDimensions: {
              kind: "known",
              value: {
                maxWidth: 8000,
                maxHeight: 8000,
              },
            },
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
        maxOutputTokens: {
          type: "integer",
          minimum: 1,
          maximum: 128_000,
          minimumScope: "application",
          maximumScope: "provider",
          default: {
            kind: "provider-default",
          },
          allowedOrigins: ["explicit"],
        },
        effort: {
          type: "string",
          values: ["low", "medium", "high", "xhigh", "max"],
          default: {
            kind: "provider-default",
          },
          allowedOrigins: ["explicit"],
        },
      },
      binding: {
        codec: "ai-sdk-messages",
        version: 1,
        settingFields: {
          maxOutputTokens: "maxOutputTokens",
          effort: "effort",
        },
        conversions: [],
      },
      routePolicy: {
        kind: "host-managed-core",
      },
      output: {
        datatype: "text",
        decoder: {
          id: "sdk-text",
          version: 1,
        },
      },
      fingerprint:
        "sha256:403fd6935da74227c25e906b64e58ac08b2b64dc8104facd6bfc2b2ef0e860bf",
      approval: {
        state: "candidate",
        reason:
          "Direct Claude API text mapping reviewed from Anthropic's published model and vision docs; no real provider run yet",
      },
      evidence: [
        {
          id: "anthropic-models-overview-2026-10-16",
          kind: "provider-docs",
          sourceUrl:
            "https://platform.claude.com/docs/en/about-claude/models/overview",
          observedOn: "2026-10-16",
          sections: ["Compare models"],
          facts: {
            modelId: "claude-fable-5-1",
            inputModalities: ["text", "image"],
            contextWindowTokens: 1_000_000,
            maxOutputTokens: 128_000,
            thinking: "Adaptive (always on)",
            defaultEffort: "high",
          },
        },
        {
          id: "anthropic-vision-2026-10-16",
          kind: "provider-docs",
          sourceUrl:
            "https://platform.claude.com/docs/en/build-with-claude/vision",
          observedOn: "2026-10-16",
          sections: ["Request limits", "Supported formats"],
          facts: {
            mimeTypes: ["image/jpeg", "image/png", "image/gif", "image/webp"],
            maxImageBytesBase64: "10 MB",
            maxImagesPerRequest: 600,
            maxDimensionsPx: 8000,
            manyImagesThreshold: 20,
            manyImagesMaxDimensionPx: 2000,
            maxRequestBytes: "32 MB",
          },
        },
        {
          id: "installed-ai-sdk-anthropic-3.0.132",
          kind: "application-source",
          paths: ["node_modules/@ai-sdk/anthropic/dist/index.mjs"],
          facts: {
            route: "host-managed-core",
            knownModel: true,
            defaultMaxOutputTokens: 128_000,
            rejectsSamplingParameters: true,
            oneUserMessage: false,
            conversation: true,
            context: "system",
            filesAudioToolsHistory: false,
            providerReasoningOptions: true,
          },
        },
        {
          id: "anthropic-effort-caching-2026-10-16",
          kind: "application-source",
          paths: [
            "evidence:b6d41d7beb5f0e1a732c345e46944707fae2f3fe693d2d021ae39a3a55dd8774",
          ],
          facts: {
            effortValues: ["low", "medium", "high", "xhigh", "max"],
            defaultEffort: "high",
            cacheTtl: "1h",
            maxBreakpoints: 4,
            lookbackPositions: 20,
            minimumCacheableTokens: 512,
          },
        },
      ],
    },
  ],
} satisfies HostedModelContract;
