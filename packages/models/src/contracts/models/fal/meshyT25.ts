import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type {
  HostedModelContract,
  SettingDomain,
} from "@splayflo/models/contracts/types";

export const MESHY_T25_ENDPOINT = "meshy/t2.5/image-to-3d";
export const MESHY_T25_MODEL = `fal:${MESHY_T25_ENDPOINT}`;
export const MESHY_T25_OPERATION = "model-from-image";
export const MESHY_T25_CONTRACT_ID = `${MESHY_T25_MODEL}#${MESHY_T25_OPERATION}`;
export const MESHY_T25_MAX_BYTES = 20 * 1024 * 1024;
export const MESHY_T25_MAX_PIXELS = 178_956_970;
export const MESHY_T25_MAX_PROMPT = 800;
export const MESHY_T25_TRIANGLES = { min: 100, max: 30_000, default: 15_000 };
export const MESHY_T25_TEXTURE_MODELS = [
  "default",
  "meshy-6-lite",
  "meshy-7",
  "meshy-n1",
] satisfies readonly string[];

const selection: HostedModelContract["selectionPolicy"] = {
  outputs: [{ modality: "model", defaultOperationId: MESHY_T25_OPERATION }],
};
const explicit = {
  default: { kind: "provider-default" },
  allowedOrigins: ["explicit"],
} satisfies Pick<SettingDomain, "default" | "allowedOrigins">;

export const MESHY_T25_CONTRACT: HostedModelContract = {
  modelRef: MESHY_T25_MODEL,
  display: { name: "Meshy T2.5", vendor: "meshy" },
  node: "model3d",
  selectionPolicy: selection,
  operations: [
    {
      schemaVersion: 1,
      contractId: MESHY_T25_CONTRACT_ID,
      modelRef: MESHY_T25_MODEL,
      operationId: MESHY_T25_OPERATION,
      revision: 1,
      fingerprint:
        "sha256:ef7b8243a4ae0af0495286da18496969df57c082e64a16a0a3e0f6624f8cc6b3",
      profileRefs: [],
      selectionPolicy: selection,
      strategy: { id: "single-image", version: 1 },
      inputs: {
        sourceImage: {
          datatype: "image",
          shape: "scalar",
          minCount: 1,
          maxCount: { kind: "known", value: 1 },
        },
      },
      textPolicy: {
        kind: "prompt",
        requirement: "optional",
        context: "reject",
        composerVersion: 1,
        blank: "omit",
        maxLength: MESHY_T25_MAX_PROMPT,
      },
      constraints: {
        sourceImage: {
          provider: {
            mimeTypes: { kind: "known", value: ["image/jpeg", "image/png"] },
            maxBytes: { kind: "known", value: MESHY_T25_MAX_BYTES },
            maxPixels: { kind: "known", value: MESHY_T25_MAX_PIXELS },
          },
          application: {
            mimeTypes: {
              kind: "known",
              value: ["image/jpeg", "image/png", "image/webp"],
            },
            maxBytes: { kind: "known", value: MAX_INPUT_IMAGE_BYTES },
          },
        },
        request: {
          scope: "application",
          maxBytes: { kind: "known", value: MAX_IMAGE_REQUEST_BYTES },
        },
      },
      settings: {
        targetPolycount: {
          type: "integer",
          minimum: MESHY_T25_TRIANGLES.min,
          maximum: MESHY_T25_TRIANGLES.max,
          minimumScope: "provider",
          maximumScope: "provider",
          ...explicit,
        },
        shouldTexture: { type: "boolean", ...explicit },
        textureModel: {
          type: "string",
          values: MESHY_T25_TEXTURE_MODELS,
          ...explicit,
        },
        poseMode: { type: "string", values: ["a-pose", "t-pose"], ...explicit },
      },
      binding: {
        codec: "fal-json",
        version: 1,
        endpointId: MESHY_T25_ENDPOINT,
        roleFields: { sourceImage: "image_url", prompt: "texture_prompt" },
        settingFields: {
          targetPolycount: "target_polycount",
          shouldTexture: "should_texture",
          textureModel: "texture_model",
          poseMode: "pose_mode",
        },
        conversions: [
          { id: "webp-to-png", version: 1, roles: ["sourceImage"] },
        ],
      },
      routePolicy: { kind: "exact-endpoint", endpointId: MESHY_T25_ENDPOINT },
      output: {
        datatype: "model",
        decoder: {
          id: "model-file",
          version: 1,
          paths: ["model_glb", "model_urls.glb"],
        },
      },
      approval: {
        state: "candidate",
        reason: "Captured fal schema and public base-color GLB on 2026-11-30.",
      },
      evidence: [
        {
          id: "schema-2026-11-30",
          kind: "provider-schema",
          sourceUrl:
            "https://api.fal.ai/v1/models?endpoint_id=meshy%2Ft2.5%2Fimage-to-3d&expand=openapi-3.0",
          observedOn: "2026-11-30",
          responseSha256:
            "a5b9f5fdeaf15cbac1530ce8c9e10e98988d7637c3967ed83544a7ae3545b525",
          facts: {
            endpoint: MESHY_T25_ENDPOINT,
            inputRequired: ["image_url"],
            triangleRange: [100, 30_000],
            maxImageBytes: MESHY_T25_MAX_BYTES,
            maxImagePixels: MESHY_T25_MAX_PIXELS,
          },
        },
        {
          id: "pricing-2026-11-30",
          kind: "provider-docs",
          sourceUrl: `https://fal.ai/models/${MESHY_T25_ENDPOINT}`,
          observedOn: "2026-11-30",
          sections: ["Pricing"],
          facts: { usdUntextured: 0.2, usdTextured: 0.6 },
        },
      ],
    },
  ],
};
