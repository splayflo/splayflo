import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const MUSEIMAGE_CONTRACT: HostedModelContract = {
  modelRef: "openrouter:meta/muse-image",
  display: {
    name: "Muse Image",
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
      contractId: "openrouter:meta/muse-image#image-references",
      modelRef: "openrouter:meta/muse-image",
      operationId: "image-references",
      revision: 2,
      fingerprint:
        "sha256:1a855461ce12a93c097c4a607418f0eff866caac1b2d3a797a00ebade788d73b",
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
            kind: "unknown",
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
      settings: {},
      binding: {
        codec: "openrouter-image-json",
        version: 1,
        settingFields: {},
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
        kind: "host-managed-core",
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
            "https://openrouter.ai/api/v1/images/models/meta/muse-image/endpoints",
          observedOn: "2026-10-03",
          responseSha256:
            "55d26ea101825567e07c13f69c6bca16c28de55c9ef51bd88bd5932ed279d0e4",
          facts: {
            endpoint: "meta/muse-image",
            maxReferences: null,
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
