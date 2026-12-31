import {
  MAX_IMAGE_REQUEST_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "@splayflo/models/contracts/imageInputLimits";
import type { HostedModelContract } from "@splayflo/models/contracts/types";

const ENDPOINT = "tripo3d/p2/image-to-3d";
const SELECTION: HostedModelContract["selectionPolicy"] = {
  outputs: [{ modality: "model", defaultOperationId: "model-from-image" }],
};

/** fal's defaults are not sent for these: the card sends each setting it shows. */
const EXPLICIT_ONLY = {
  default: { kind: "provider-default" },
  allowedOrigins: ["explicit"],
} as const;

/**
 * The candidate record; `REVIEWED_CONTRACTS` grants an approved copy. Rules
 * between settings (Texture None sends `texture` and `pbr` both false; quads
 * allow 25,000 faces) are the node's, not the contract's: one setting here is
 * one key with one flat range. Neither seed (`model_seed`, `texture_seed`) nor
 * `enable_safety_checker` is sent.
 */
export const TRIPO_P2_CONTRACT: HostedModelContract = {
  modelRef: "fal:tripo3d/p2/image-to-3d",
  display: { name: "Tripo P2", vendor: "tripo3d" },
  node: "model3d",
  selectionPolicy: SELECTION,
  operations: [
    {
      schemaVersion: 1,
      contractId: "fal:tripo3d/p2/image-to-3d#model-from-image",
      modelRef: "fal:tripo3d/p2/image-to-3d",
      operationId: "model-from-image",
      revision: 2,
      fingerprint:
        "sha256:acc1d80d3bd8a054a232dccc783db1992a8d7902e1e8f8ab6c8823e7ea1becbf",
      profileRefs: [],
      selectionPolicy: SELECTION,
      strategy: { id: "single-image", version: 1 },
      inputs: {
        sourceImage: {
          datatype: "image",
          shape: "scalar",
          minCount: 1,
          maxCount: { kind: "known", value: 1 },
        },
      },
      textPolicy: { kind: "none" },
      constraints: {
        sourceImage: {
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
        request: {
          scope: "application",
          maxBytes: { kind: "known", value: MAX_IMAGE_REQUEST_BYTES },
        },
      },
      // Sets are listed sorted, as decoding sorts them.
      settings: {
        autoSize: { type: "boolean", ...EXPLICIT_ONLY },
        delight: { type: "boolean", ...EXPLICIT_ONLY },
        exportOrientation: {
          type: "string",
          values: ["+x", "+y", "-x", "-y"],
          ...EXPLICIT_ONLY,
        },
        exportUv: { type: "boolean", ...EXPLICIT_ONLY },
        faceLimit: {
          type: "integer",
          minimum: 48,
          maximum: 50_000,
          minimumScope: "provider",
          maximumScope: "provider",
          ...EXPLICIT_ONLY,
        },
        pbr: { type: "boolean", ...EXPLICIT_ONLY },
        quad: { type: "boolean", ...EXPLICIT_ONLY },
        texture: { type: "boolean", ...EXPLICIT_ONLY },
        textureQuality: {
          type: "string",
          values: ["detailed", "extreme", "fast", "standard"],
          ...EXPLICIT_ONLY,
        },
        textureVersion: {
          type: "string",
          values: ["v2.5-20250123", "v3.0-20250812", "v3.5-20260815"],
          ...EXPLICIT_ONLY,
        },
      },
      binding: {
        codec: "fal-json",
        version: 1,
        endpointId: ENDPOINT,
        roleFields: { sourceImage: "image_url" },
        settingFields: {
          autoSize: "auto_size",
          delight: "delight",
          exportOrientation: "export_orientation",
          exportUv: "export_uv",
          faceLimit: "face_limit",
          pbr: "pbr",
          quad: "quad",
          texture: "texture",
          textureQuality: "texture_quality",
          textureVersion: "texture_version",
        },
        conversions: [],
      },
      routePolicy: { kind: "exact-endpoint", endpointId: ENDPOINT },
      // Quads come back as an FBX only (`model_urls.glb` is null: glTF has no
      // quad face), so a quad run reads the FBX first. A triangle run reads the
      // textured file first, so a paid texture is never lost to the base mesh.
      output: {
        datatype: "model",
        decoder: {
          id: "model-file",
          version: 1,
          paths: [
            "model_urls.pbr_model",
            "model_urls.glb",
            "model_mesh",
            "model_urls.fbx",
            "model_urls.base_model",
          ],
          override: {
            setting: "quad",
            equals: true,
            paths: [
              "model_urls.fbx",
              "model_mesh",
              "model_urls.pbr_model",
              "model_urls.glb",
              "model_urls.base_model",
            ],
          },
        },
      },
      approval: {
        state: "candidate",
        reason:
          "Captured fal schema 2026-10-25 and fal's price text; conformance case and grant in REVIEWED_CONTRACTS; no paid run for testing",
      },
      evidence: [
        {
          id: "schema-2026-10-25",
          kind: "provider-schema",
          sourceUrl:
            "https://api.fal.ai/v1/models?endpoint_id=tripo3d%2Fp2%2Fimage-to-3d&expand=openapi-3.0",
          observedOn: "2026-10-25",
          responseSha256:
            "c687e4164b738bbb25be6dfbc257f9bf33646145b130199f4b6e2ba8a6148873",
          facts: {
            endpoint: ENDPOINT,
            inputRequired: ["image_url"],
            inputPropertyNames: [
              "auto_size",
              "delight",
              "enable_safety_checker",
              "export_orientation",
              "export_uv",
              "face_limit",
              "image_url",
              "model_seed",
              "pbr",
              "quad",
              "texture",
              "texture_quality",
              "texture_seed",
              "texture_version",
            ],
            faceLimitRange: [48, 50_000],
            faceLimitWithQuads: 25_000,
            outputRequired: ["model_mesh", "model_urls"],
            providerImageLimitsPublished: false,
          },
        },
        {
          id: "pricing-2026-10-25",
          kind: "provider-docs",
          sourceUrl: `https://fal.ai/models/${ENDPOINT}`,
          observedOn: "2026-10-25",
          sections: ["Pricing"],
          facts: {
            usdUntextured: 1,
            usdTexturedFastOrStandard: 1.1,
            usdTexturedDetailed: 1.2,
            usdTexturedExtreme: 1.3,
            quadsAddNothing: true,
          },
        },
        {
          id: "observed-results-2026-10-24",
          kind: "application-source",
          paths: [
            "evidence:c128061936786783c251479d411ebc2d2b4660e2f2f6b0e34ea82f08071bb1be",
          ],
          facts: {
            answer:
              "one binary FBX under model_mesh, model_urls.fbx and model_urls.base_model with quads, glb and pbr_model null; face_limit over 25,000 with quads answered 422",
          },
        },
      ],
    },
  ],
};
