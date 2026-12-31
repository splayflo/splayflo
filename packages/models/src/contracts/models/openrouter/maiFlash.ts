import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const MAIFLASH_CONTRACT: HostedModelContract = {
  modelRef: "openrouter:microsoft/mai-image-2.6-flash",
  display: {
    name: "MAI Image 2.6 Flash",
  },
  selectionPolicy: {
    outputs: [
      {
        modality: "image",
        defaultOperationId: "image-references",
        imageOperationId: "image-references",
      },
    ],
  },
  operations: [
    {
      schemaVersion: 1,
      contractId: "openrouter:microsoft/mai-image-2.6-flash#image-references",
      modelRef: "openrouter:microsoft/mai-image-2.6-flash",
      operationId: "image-references",
      revision: 2,
      fingerprint:
        "sha256:63692348f00de9f29935cab87bb0fd4b15017ef02952374dc3d335cca1043d9a",
      profileRefs: [
        {
          id: "reference-images",
          revision: 1,
        },
      ],
      selectionPolicy: {
        outputs: [
          {
            modality: "image",
            defaultOperationId: "image-references",
            imageOperationId: "image-references",
          },
        ],
      },
      strategy: {
        id: "reference-images",
        version: 1,
      },
      inputs: {
        references: {
          datatype: "image",
          shape: "ordered-array",
          hostMaxCount: { kind: "known", value: 16 },
          minCount: 0,
          maxCount: {
            kind: "known",
            value: 5,
          },
        },
      },
      textPolicy: {
        kind: "prompt",
        requirement: "required",
        context: "prepend",
        composerVersion: 1,
        blank: "omit",
      },
      constraints: {
        request: {
          scope: "application",
          maxBytes: {
            kind: "known",
            value: MAX_IMAGE_REQUEST_BYTES,
          },
        },
        references: {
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
            alpha: "unknown",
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
        aspectRatio: {
          type: "string",
          values: ["1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3", "auto"],
          default: {
            kind: "provider-default",
          },
          allowedOrigins: ["explicit"],
        },
      },
      binding: {
        codec: "openrouter-image-json",
        version: 1,
        settingFields: {
          aspectRatio: "aspect_ratio",
        },
        conversions: [
          {
            id: "webp-to-png",
            version: 1,
            roles: ["references"],
          },
        ],
        apiPath: "/api/v1/images",
      },
      routePolicy: {
        kind: "pinned",
        provider: "azure",
      },
      output: {
        datatype: "image",
        decoder: {
          id: "openrouter-image-base64",
          version: 1,
        },
      },
      approval: {
        state: "candidate",
        reason:
          "Captured media facts; private mock codec conformance required before preview approval; production activation belongs to E",
      },
      evidence: [
        {
          id: "schema-2026-10-03",
          kind: "provider-schema",
          sourceUrl:
            "https://openrouter.ai/api/v1/images/models/microsoft/mai-image-2.6-flash/endpoints",
          observedOn: "2026-10-03",
          responseSha256:
            "fb511bdfca32c8fcd7d87b6012532f9c870d31556d5b3e4362580c7068711de3",
          facts: {
            endpoint: "microsoft/mai-image-2.6-flash",
            maxReferences: 5,
            maskSupported: false,
          },
        },
        {
          id: "reviewed-media-facts",
          kind: "application-source",
          paths: [
            "evidence:a98d3535660a6569443cb86a45203f049b00e0a76291a74247a6d8d372127a74",
            "evidence:997a905b75bb85f3df8d4b3a78347b334be2c95c6e0f4674b9f338428526f0a6",
          ],
          facts: {
            hostMaxReferences: 16,
            applicationIntegerDurationChoices: null,
          },
        },
      ],
    },
  ],
} satisfies HostedModelContract;
