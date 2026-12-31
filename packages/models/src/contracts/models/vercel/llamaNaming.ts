import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const VERCEL_LLAMA_NAMING: HostedModelContract = {
  modelRef: "vercel:meta/llama-3.1-8b",
  display: {
    name: "Llama 3.1 8B Instruct",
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
      contractId: "vercel:meta/llama-3.1-8b#text-generation",
      modelRef: "vercel:meta/llama-3.1-8b",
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
        "sha256:7c29081b0c13c2f47b8142bc2b5b4db6863d086ce194d1055f6ffb859cb1581d",
      approval: {
        state: "candidate",
        reason:
          "Core mapping reviewed for private development/mock conformance only; production activation belongs to slice E",
      },
      evidence: [
        {
          id: "vercel-catalog-2026-10-04",
          kind: "provider-schema",
          sourceUrl: "https://ai-gateway.vercel.sh/v1/models",
          observedOn: "2026-10-04",
          responseSha256:
            "9ff24b810d6f6a3810beba6a0c06ad26edafb79ffdacb898dc5392dc9115d5b1",
          facts: {
            modelId: "meta/llama-3.1-8b",
            inputModalities: ["text"],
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
          },
        },
        {
          id: "vercel-core-messages-v1",
          kind: "provider-docs",
          sourceUrl: "https://ai-sdk.dev/providers/ai-sdk-providers/ai-gateway",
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
            "evidence:9efef77f677236347bac8073b4e38df41e599efcd2eff86674fec5d09b9eba39",
            "evidence:55e9f2da23d2d796cc050529c8c85ccaa52f0f5be5f46235f1a496ede461ba65",
            "evidence:2d8b6e34d328b33851a54a3c3b6690eb4a9505901c71412ff218b51ebfd4af06",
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
