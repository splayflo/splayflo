import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const VERCEL_GEMINI38_FLASH_TEXT: HostedModelContract = {
  modelRef: "vercel:google/gemini-3.8-flash",
  display: {
    name: "Gemini 3.8 Flash",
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
      contractId: "vercel:google/gemini-3.8-flash#text-generation",
      modelRef: "vercel:google/gemini-3.8-flash",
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
          maximum: 65_535,
          maximumScope: "provider",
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
        "sha256:39ee9409dbddb4a048c89296177a490678b516b5d2cc96ada8d25b865a5ee2d9",
      approval: {
        state: "candidate",
        reason:
          "Core mapping reviewed for private development/mock conformance only; production activation belongs to slice E",
      },
      evidence: [
        {
          id: "vercel-catalog-2026-10-29",
          kind: "provider-schema",
          sourceUrl: "https://ai-gateway.vercel.sh/v1/models",
          observedOn: "2026-10-29",
          responseSha256:
            "36e52ecd2aedcac595e0b81de40e572194d4243907cd551a53d30496fe3f3034",
          facts: {
            modelId: "google/gemini-3.8-flash",
            inputModalities: ["text", "image", "pdf", "video"],
            maxOutputTokens: 65_535,
            supportedParameters: ["max_tokens"],
          },
        },
        {
          id: "image-understanding",
          kind: "provider-docs",
          sourceUrl:
            "https://ai.google.dev/gemini-api/docs/image-understanding",
          observedOn: "2026-10-29",
          sections: ["Object detection"],
          facts: {
            boxOrder: "ymin,xmin,ymax,xmax",
            boxCoordinateMaximum: 1000,
          },
        },
        {
          id: "installed-message-codec",
          kind: "application-source",
          paths: [
            "evidence:75b1bbb9eebe3ce4dc35d054bd337397183f431d92d7bcb267cdc1788ef1ed41",
            "apps/server/src/core/llm/contracts/encodeTextOperation.ts",
          ],
          facts: {
            imageCapacityUnknown: true,
            providerDefaults: true,
          },
        },
      ],
    },
  ],
} satisfies HostedModelContract;
