import type { HostedModelContract } from "@splayflo/models/contracts/types";

export const SCHNELL_CONTRACT: HostedModelContract = {
  modelRef: "fal:fal-ai/flux/schnell",
  display: {
    name: "FLUX.1 Schnell",
  },
  selectionPolicy: {
    outputs: [
      {
        modality: "image",
        defaultOperationId: "image-generation",
      },
    ],
  },
  operations: [
    {
      schemaVersion: 1,
      contractId: "fal:fal-ai/flux/schnell#image-generation",
      modelRef: "fal:fal-ai/flux/schnell",
      operationId: "image-generation",
      revision: 1,
      fingerprint:
        "sha256:74153111ac626f5abc88c8bc94e8067d28e80bcb7e352ce40cb7c6693e96d2b1",
      profileRefs: [],
      selectionPolicy: {
        outputs: [
          {
            modality: "image",
            defaultOperationId: "image-generation",
          },
        ],
      },
      strategy: {
        id: "text-prompt",
        version: 1,
      },
      inputs: {},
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
            value: 15_728_640,
          },
        },
      },
      settings: {
        imageSize: {
          type: "string",
          default: {
            kind: "value",
            value: "landscape_4_3",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: [
            "square_hd",
            "square",
            "portrait_4_3",
            "portrait_16_9",
            "landscape_4_3",
            "landscape_16_9",
          ],
        },
        outputFormat: {
          type: "string",
          default: {
            kind: "value",
            value: "jpeg",
          },
          allowedOrigins: ["explicit", "operation-default"],
          values: ["jpeg", "png"],
        },
        seed: {
          type: "integer",
          default: {
            kind: "provider-default",
          },
          allowedOrigins: ["explicit", "generated"],
          minimum: 0,
          minimumScope: "application",
        },
      },
      binding: {
        codec: "fal-json",
        version: 1,
        settingFields: {
          imageSize: "image_size",
          outputFormat: "output_format",
          seed: "seed",
        },
        conversions: [],
        endpointId: "fal-ai/flux/schnell",
        roleFields: {
          prompt: "prompt",
        },
        outputCountField: "num_images",
      },
      routePolicy: {
        kind: "exact-endpoint",
        endpointId: "fal-ai/flux/schnell",
      },
      output: {
        datatype: "image",
        decoder: {
          id: "single-image-url",
          version: 1,
          field: "images",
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
            "https://api.fal.ai/v1/models?endpoint_id=fal-ai/flux/schnell&expand=openapi-3.0",
          observedOn: "2026-10-03",
          responseSha256:
            "8cc55534c2f72f4e87233f5a3074e75abbe5399fe86f392f7399f9bd9f09e959",
          facts: {
            endpoint: "fal-ai/flux/schnell",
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
            hostMaxReferences: null,
            applicationIntegerDurationChoices: null,
          },
        },
      ],
    },
  ],
} satisfies HostedModelContract;
