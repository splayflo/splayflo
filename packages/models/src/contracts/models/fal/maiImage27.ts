import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type {
  HostedModelContract,
  OperationContract,
} from "@splayflo/models/contracts/types";

export const MAI_IMAGE_27_REVIEWED_ON = "2026-11-22";

const SELECTION = {
  outputs: [
    {
      modality: "image",
      defaultOperationId: "image-generation",
      imageOperationId: "image-references",
    },
  ],
} satisfies HostedModelContract["selectionPolicy"];

type EndpointEvidence = { fingerprint: string; responseSha256: string };

function maiImage27({
  modelId,
  name,
  endpoints,
}: {
  modelId: string;
  name: string;
  endpoints: Record<"text-to-image" | "edit", EndpointEvidence>;
}): HostedModelContract {
  const modelRef = `fal:${modelId}`;
  return {
    modelRef,
    display: { name },
    selectionPolicy: SELECTION,
    operations: (
      ["text-to-image", "edit"] satisfies (keyof typeof endpoints)[]
    ).map((suffix): OperationContract => {
      const edit = suffix === "edit";
      const endpointId = `${modelId}/${suffix}`;
      const operationId = edit ? "image-references" : "image-generation";
      return {
        schemaVersion: 1,
        contractId: `${modelRef}#${operationId}`,
        modelRef,
        operationId,
        revision: 1,
        fingerprint: endpoints[suffix].fingerprint,
        profileRefs: [],
        selectionPolicy: SELECTION,
        ...(edit
          ? {
              strategy: { id: "reference-images", version: 1 },
              inputs: {
                references: {
                  datatype: "image",
                  shape: "ordered-array",
                  minCount: 1,
                  maxCount: { kind: "known", value: 5 },
                },
              },
            }
          : { strategy: { id: "text-prompt", version: 1 }, inputs: {} }),
        textPolicy: {
          kind: "prompt",
          requirement: "required",
          context: "prepend",
          composerVersion: 1,
          maxLength: 32_000,
          blank: "omit",
        },
        constraints: {
          request: {
            scope: "application",
            maxBytes: {
              kind: "known",
              value: edit ? MAX_IMAGE_REQUEST_BYTES : 15_728_640,
            },
          },
          ...(edit && {
            references: {
              provider: {},
              application: {
                mimeTypes: {
                  kind: "known",
                  value: ["image/jpeg", "image/png", "image/webp"],
                },
                maxBytes: { kind: "known", value: MAX_INPUT_IMAGE_BYTES },
              },
            },
          }),
        },
        settings: {
          imageSize: {
            type: "string",
            values: [
              "square_hd",
              "portrait_4_3",
              "landscape_4_3",
              "portrait_3_2",
              "landscape_3_2",
              "portrait_16_9",
              "landscape_16_9",
            ],
            default: { kind: "provider-default" },
            allowedOrigins: ["explicit"],
          },
          imageResolution: {
            type: "string",
            values: ["1K", "2K"],
            default: { kind: "value", value: "1K" },
            allowedOrigins: ["explicit", "operation-default"],
          },
          outputFormat: {
            type: "string",
            values: ["jpeg", "png", "webp"],
            default: { kind: "value", value: "webp" },
            allowedOrigins: ["explicit", "operation-default"],
          },
        },
        binding: {
          codec: "fal-json",
          version: 1,
          endpointId,
          settingFields: {
            imageSize: "image_size",
            imageResolution: "resolution",
            outputFormat: "output_format",
          },
          roleFields: {
            prompt: "prompt",
            ...(edit && { references: "image_urls" }),
          },
          conversions: [],
        },
        routePolicy: { kind: "exact-endpoint", endpointId },
        output: {
          datatype: "image",
          decoder: { id: "single-image-url", version: 1, field: "images" },
        },
        approval: {
          state: "candidate",
          reason: "Captured fal endpoint schema",
        },
        evidence: [
          {
            id: "fal-image-schema-2026-11-22",
            kind: "provider-schema",
            sourceUrl: `https://api.fal.ai/v1/models?endpoint_id=${endpointId}&expand=openapi-3.0`,
            observedOn: MAI_IMAGE_27_REVIEWED_ON,
            responseSha256: endpoints[suffix].responseSha256,
            facts: {
              endpoint: endpointId,
              maxReferences: edit ? 5 : null,
              maskSupported: false,
            },
          },
        ],
      };
    }),
  };
}

export const MAI_IMAGE_27_CONTRACTS = [
  maiImage27({
    modelId: "microsoft/mai-image-2.7",
    name: "MAI Image 2.7",
    endpoints: {
      "text-to-image": {
        fingerprint:
          "sha256:de747762de7d946610edc7ebf1d65780200575f28a8bcc7184408aee37aed0de",
        responseSha256:
          "8e6a32bbe11bf7ca09c9c35f730d1b0f5b4b18a639038985c71aadddc6bf46d3",
      },
      edit: {
        fingerprint:
          "sha256:aaec9679faf914bae0fd5207df39a80802682c6cb80b2ca744077253fe915380",
        responseSha256:
          "0cb6e0240646e73dd4185cf468439cfe4477f5b0296db2be32531f8fa2c4b2aa",
      },
    },
  }),
  maiImage27({
    modelId: "microsoft/mai-image-2.7/flash",
    name: "MAI Image 2.7 Flash",
    endpoints: {
      "text-to-image": {
        fingerprint:
          "sha256:1e2c267e0ff9c6af6fdcaac18b040e1e626ccb89621258f4927bf0b75032f7a2",
        responseSha256:
          "ecbcd8812edd84cedbbc6c892230afd1c50bc26a4805f5964c08bea7b26fed1c",
      },
      edit: {
        fingerprint:
          "sha256:3145cc74d394a5cf452bfe1f34b08651354026a02aea83b73810957fb6e8a959",
        responseSha256:
          "ce914e55fe2fbba0448e9873191c8884549c24da8f1cb54ca5aa3051d6092124",
      },
    },
  }),
];
