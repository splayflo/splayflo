import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const OPENROUTER_LLAMA_NAMING: HostedModelContract = {
  modelRef: "openrouter:meta-llama/llama-3.1-8b-instruct",
  display: {
    name: "Meta: Llama 3.1 8B Instruct",
  },
  selectionPolicy: {
    outputs: [
      {
        modality: "text",
        defaultOperationId: "text-generation",
      },
    ],
  },
  operations: [
    {
      schemaVersion: 1,
      contractId: "openrouter:meta-llama/llama-3.1-8b-instruct#text-generation",
      modelRef: "openrouter:meta-llama/llama-3.1-8b-instruct",
      operationId: "text-generation",
      revision: 1,
      profileRefs: [],
      selectionPolicy: {
        outputs: [
          {
            modality: "text",
            defaultOperationId: "text-generation",
          },
        ],
      },
      strategy: {
        id: "message-content",
        version: 1,
      },
      inputs: {},
      textPolicy: {
        kind: "messages",
        userText: "required",
        context: "system-message",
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
        topP: {
          type: "number",
          minimum: 0,
          maximum: 1,
          minimumScope: "application",
          maximumScope: "application",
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
        frequencyPenalty: {
          type: "number",
          minimum: -2,
          maximum: 2,
          minimumScope: "application",
          maximumScope: "application",
          default: {
            kind: "provider-default",
          },
          allowedOrigins: ["explicit"],
        },
        presencePenalty: {
          type: "number",
          minimum: -2,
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
          topP: "topP",
          seed: "seed",
          frequencyPenalty: "frequencyPenalty",
          presencePenalty: "presencePenalty",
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
        "sha256:2f3516b96d94c0cc8cb4d22c2f756c4b54ad59cf2f2fbe8304b69a0e46d12050",
      approval: {
        state: "candidate",
        reason:
          "Core mapping reviewed for private development/mock conformance only; production activation belongs to slice E",
      },
      evidence: [
        {
          id: "openrouter-catalog-2026-10-04",
          kind: "provider-schema",
          sourceUrl: "https://openrouter.ai/api/v1/models",
          observedOn: "2026-10-04",
          responseSha256:
            "0f1f47e8ae1526b976a49bde63cba90e9f79434466faf7b52d9b4e0915d4910e",
          facts: {
            modelId: "meta-llama/llama-3.1-8b-instruct",
            inputModalities: ["text"],
            supportedParameters: [
              "frequency_penalty",
              "logit_bias",
              "logprobs",
              "max_tokens",
              "min_p",
              "presence_penalty",
              "repetition_penalty",
              "response_format",
              "seed",
              "stop",
              "structured_outputs",
              "temperature",
              "tool_choice",
              "tools",
              "top_k",
              "top_logprobs",
              "top_p",
            ],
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
            unknownImageCapacity: false,
          },
        },
        {
          id: "installed-core-encoding",
          kind: "application-source",
          paths: [
            "evidence:9dd2ae83a9a6648aa7b2892f87720f84556e4980af41706f92b739f591be05b0",
            "evidence:55e9f2da23d2d796cc050529c8c85ccaa52f0f5be5f46235f1a496ede461ba65",
            "evidence:ae1c32302d4542a9691e62e8fbd37db9d5f139cc50ad95c887f0ced40d9961a5",
            "evidence:96af6434866a639577e7448d2dcdedd4e08276059848d1494b7d1ee5935bb2a4",
            "evidence:b381d12d2880b6a9b3951207acf109186eae37b370c688c0e788c46c98f2dc46",
          ],
          facts: {
            oneUserMessage: true,
            context: "system",
            filesAudioToolsHistory: false,
            applicationMaxImageBytes: 10_485_760,
            applicationMaxRequestBytes: 15_728_640,
            providerReasoningOptions: false,
          },
        },
      ],
    },
  ],
} satisfies HostedModelContract;
