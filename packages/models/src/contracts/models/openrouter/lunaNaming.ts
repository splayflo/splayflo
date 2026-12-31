import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const OPENROUTER_LUNA_NAMING: HostedModelContract = {
  modelRef: "openrouter:openai/gpt-6-luna",
  display: {
    name: "OpenAI: GPT-6 Luna",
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
      contractId: "openrouter:openai/gpt-6-luna#text-generation",
      modelRef: "openrouter:openai/gpt-6-luna",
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
          minimumScope: "application",
          default: {
            kind: "provider-default",
          },
          allowedOrigins: ["explicit"],
        },
        seed: {
          type: "integer",
          minimum: 0,
          minimumScope: "application",
          default: {
            kind: "provider-default",
          },
          allowedOrigins: ["explicit"],
        },
        effort: {
          type: "string",
          values: ["none", "low", "medium", "high", "xhigh"],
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
          seed: "seed",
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
        "sha256:684f366a90655f334f04422cc7b92c6276b85c4f0cf21c2a6b43b0d8bb2fbc6c",
      approval: {
        state: "candidate",
        reason:
          "Replaces openai/gpt-4.1-nano, which OpenAI retires on 2026-10-23",
      },
      evidence: [
        {
          id: "openrouter-catalog-2026-10-23",
          kind: "provider-schema",
          sourceUrl: "https://openrouter.ai/api/v1/models",
          observedOn: "2026-10-23",
          responseSha256:
            "8716288b822ebd06bb9c53428450ae62d0e3894b797da872d1b109e9293665f5",
          facts: {
            modelId: "openai/gpt-6-luna",
            contextLength: 1_050_000,
            maxCompletionTokens: 128_000,
            inputModalities: ["file", "image", "text"],
            supportedParameters: [
              "include_reasoning",
              "max_completion_tokens",
              "max_tokens",
              "reasoning",
              "reasoning_effort",
              "response_format",
              "seed",
              "structured_outputs",
              "tool_choice",
              "tools",
              "verbosity",
            ],
            reasoning: {
              mandatory: false,
              defaultEnabled: true,
              supportedEfforts: [
                "max",
                "xhigh",
                "high",
                "medium",
                "low",
                "none",
              ],
              defaultEffort: "medium",
            },
          },
        },
        {
          id: "openrouter-core-messages-v1",
          kind: "provider-docs",
          sourceUrl:
            "https://openrouter.ai/docs/guides/routing/provider-selection",
          observedOn: "2026-10-04",
          sections: ["Language model messages", "Provider routing"],
          facts: {
            route: "host-managed-core",
            unknownImageCapacity: true,
          },
        },
        {
          id: "openai-reasoning-effort-2026-10-23",
          kind: "application-source",
          paths: [
            "evidence:e9bf949a2c41d3b8115ae1d4389240009a1bd70e34a5d46b85d253c120758061",
            "evidence:7da8b10774c3131ab0337583df359c083163e7ea444d5b69073e08379d0eac0c",
          ],
          facts: {
            route: "host-managed-core",
            oneUserMessage: true,
            context: "system",
            filesAudioToolsHistory: false,
            applicationMaxImageBytes: 10_485_760,
            applicationMaxRequestBytes: 15_728_640,
            providerReasoningOptions: true,
            effortDestination: "providerOptions.openrouter.reasoning.effort",
            sdkEffortValues: [
              "xhigh",
              "high",
              "medium",
              "low",
              "minimal",
              "none",
            ],
            namingEffort: "none",
          },
        },
      ],
    },
  ],
} satisfies HostedModelContract;
