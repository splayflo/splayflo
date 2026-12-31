import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const VERCEL_LUNA_NAMING: HostedModelContract = {
  modelRef: "vercel:openai/gpt-6-luna",
  display: {
    name: "GPT-6 Luna",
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
      contractId: "vercel:openai/gpt-6-luna#text-generation",
      modelRef: "vercel:openai/gpt-6-luna",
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
        effort: {
          type: "string",
          values: ["none", "low", "medium", "high", "xhigh", "max"],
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
        "sha256:1a69d93b732f06b2c00489045af67951212f2d446d948b69772ee14ece45b592",
      approval: {
        state: "candidate",
        reason:
          "Replaces openai/gpt-4.1-nano, which OpenAI retires on 2026-10-23",
      },
      evidence: [
        {
          id: "vercel-catalog-2026-10-23",
          kind: "provider-schema",
          sourceUrl: "https://ai-gateway.vercel.sh/v1/models",
          observedOn: "2026-10-23",
          responseSha256:
            "3cfa7bcd60db0dd3d7514a151e583e6592fc361d184f0ebf7f814d856888fc36",
          facts: {
            modelId: "openai/gpt-6-luna",
            contextWindow: 1_050_000,
            maxTokens: 128_000,
            inputModalities: ["text", "image", "pdf"],
            supportedParameters: [
              "max_tokens",
              "temperature",
              "stop",
              "tools",
              "tool_choice",
              "reasoning",
              "include_reasoning",
              "response_format",
              "structured_outputs",
            ],
            reasoningOptions: [
              { type: "toggle" },
              {
                type: "effort",
                values: ["none", "low", "medium", "high", "xhigh", "max"],
              },
            ],
          },
        },
        {
          id: "vercel-reasoning-docs-2026-10-23",
          kind: "provider-docs",
          sourceUrl:
            "https://vercel.com/docs/ai-gateway/models-and-providers/reasoning",
          observedOn: "2026-10-23",
          sections: ["Provider options", "Precedence"],
          facts: {
            effortDestination: "providerOptions.openai.reasoningEffort",
            providerOptionsTakePrecedence: true,
          },
        },
        {
          id: "openai-reasoning-effort-2026-10-23",
          kind: "application-source",
          paths: [
            "evidence:aa15206a41c0a75dff24f3a9f527c9793e72b7eb5c67fa618cf1f9ab1d3467d0",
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
            namingEffort: "none",
          },
        },
      ],
    },
  ],
} satisfies HostedModelContract;
