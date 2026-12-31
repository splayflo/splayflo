import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const VERCEL_DEEPSEEK_FLASH_TEXT: HostedModelContract = {
  modelRef: "vercel:deepseek/deepseek-v4.1-flash",
  display: {
    name: "DeepSeek V4.1 Flash",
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
      contractId: "vercel:deepseek/deepseek-v4.1-flash#text-generation",
      modelRef: "vercel:deepseek/deepseek-v4.1-flash",
      operationId: "text-generation",
      revision: 2,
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
            kind: "unknown",
          },
        },
      },
      textPolicy: {
        kind: "messages",
        userText: "optional",
        context: "system-message",
        conversation: {
          version: 1,
          caching: { kind: "implicit" },
        },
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
              kind: "unknown",
            },
            maxBytes: {
              kind: "unknown",
            },
            rawDimensions: {
              kind: "unknown",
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
          maximum: 32_768,
          minimumScope: "application",
          maximumScope: "provider",
          default: {
            kind: "provider-default",
          },
          allowedOrigins: ["explicit"],
        },
        temperature: {
          type: "number",
          minimum: 0,
          maximum: 2,
          minimumScope: "application",
          maximumScope: "application",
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
          temperature: "temperature",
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
        "sha256:791c18656e502e6be9d1353680614b8713cec5a6d1424bea741c88cbcd6bfb47",
      approval: {
        state: "candidate",
        reason: "Reviewed for chat conversations; no real provider run yet",
      },
      evidence: [
        {
          id: "vercel-catalog-2026-10-16",
          kind: "provider-schema",
          sourceUrl: "https://ai-gateway.vercel.sh/v1/models",
          observedOn: "2026-10-16",
          responseSha256:
            "8e28b2dbdea95c44ea4c3aef36c8696db1e95b28bf4f530ea8278c30b478754d",
          facts: {
            modelId: "deepseek/deepseek-v4.1-flash",
            contextWindow: 1_048_576,
            maxTokens: 32_768,
            inputModalities: ["text", "image"],
            tags: [
              "reasoning",
              "tool-use",
              "implicit-caching",
              "vision",
              "structured-output",
            ],
            reasoningOptions: [
              { type: "toggle" },
              { type: "effort", values: ["none", "low", "high", "max"] },
            ],
            pricing: {
              input: "0.0000003",
              output: "0.0000012",
              inputCacheRead: "0.000000007",
            },
          },
        },
        {
          id: "installed-core-encoding-2026-10-16",
          kind: "application-source",
          paths: [
            "evidence:9651df6cfb9ad37c94c00e6b40b62582321be7afc217aa1bf991e8e2bfcaa906",
          ],
          facts: {
            conversation: true,
            caching: "implicit",
            reasoningSettingReviewed: false,
            providerImageLimits: "unknown",
            applicationMaxImageBytes: 10_485_760,
            applicationMaxRequestBytes: 15_728_640,
          },
        },
      ],
    },
  ],
} satisfies HostedModelContract;
