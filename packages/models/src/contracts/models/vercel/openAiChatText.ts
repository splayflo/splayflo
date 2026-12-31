import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

const SELECTION = {
  outputs: [
    {
      modality: "text",
      defaultOperationId: "text-generation",
      imageOperationId: "text-generation",
    },
  ],
} satisfies HostedModelContract["selectionPolicy"];

function openAiChatText(
  modelId: string,
  name: string,
  effort: readonly string[],
  fingerprint: string
): HostedModelContract {
  const modelRef = `vercel:${modelId}`;
  return {
    modelRef,
    node: "chat",
    display: { name },
    selectionPolicy: SELECTION,
    operations: [
      {
        schemaVersion: 1,
        contractId: `${modelRef}#text-generation`,
        modelRef,
        operationId: "text-generation",
        revision: 1,
        profileRefs: [],
        selectionPolicy: SELECTION,
        strategy: { id: "message-content", version: 1 },
        inputs: {
          messageImages: {
            datatype: "image",
            shape: "ordered-array",
            minCount: 0,
            maxCount: { kind: "unknown" },
          },
        },
        textPolicy: {
          kind: "messages",
          userText: "optional",
          context: "system-message",
          conversation: { version: 1, caching: { kind: "implicit" } },
        },
        constraints: {
          request: {
            scope: "application",
            maxBytes: { kind: "known", value: MAX_IMAGE_REQUEST_BYTES },
          },
          messageImages: {
            provider: {
              mimeTypes: { kind: "unknown" },
              maxBytes: { kind: "unknown" },
              rawDimensions: { kind: "unknown" },
            },
            application: {
              mimeTypes: {
                kind: "known",
                value: ["image/jpeg", "image/png", "image/webp"],
              },
              maxBytes: { kind: "known", value: MAX_INPUT_IMAGE_BYTES },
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
            default: { kind: "provider-default" },
            allowedOrigins: ["explicit"],
          },
          effort: {
            type: "string",
            values: effort,
            default: { kind: "provider-default" },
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
        routePolicy: { kind: "host-managed-core" },
        output: { datatype: "text", decoder: { id: "sdk-text", version: 1 } },
        fingerprint,
        approval: {
          state: "candidate",
          reason: "Reviewed for Chat with images and implicit caching",
        },
        evidence: [
          {
            id: "vercel-catalog-2026-11-24",
            kind: "provider-schema",
            sourceUrl: "https://ai-gateway.vercel.sh/v1/models",
            observedOn: "2026-11-24",
            responseSha256:
              "91f1e9b7810c05e7f209f14a315af670e3b972c371eb3f287b9426c7d769bec5",
            facts: {
              modelId,
              contextWindow: 1_050_000,
              maxTokens: 128_000,
              inputModalities: ["text", "image", "pdf"],
              caching: "implicit",
              effortValues: effort,
            },
          },
          {
            id: "vercel-reasoning-docs-2026-11-24",
            kind: "provider-docs",
            sourceUrl:
              "https://vercel.com/docs/ai-gateway/models-and-providers/reasoning",
            observedOn: "2026-11-24",
            sections: ["Provider options"],
            facts: {
              effortDestination: "providerOptions.openai.reasoningEffort",
            },
          },
        ],
      },
    ],
  };
}

const REASONING_LEVELS = ["low", "medium", "high", "xhigh", "max"];

export const VERCEL_SOL_CHAT = openAiChatText(
  "openai/gpt-6.2-sol",
  "GPT-6.2 Sol",
  REASONING_LEVELS,
  "sha256:41878af4eb703ba8026e616ad9176a6fdb2dad55a31e630914755cb1840f0ac3"
);

export const VERCEL_TERRA_CHAT = openAiChatText(
  "openai/gpt-6.1-terra",
  "GPT-6.1 Terra",
  ["none", ...REASONING_LEVELS],
  "sha256:5adf6104f7cc9a16f628c21be7082e6d5a427ad6e0fdf815fa47a83b55ddb455"
);
