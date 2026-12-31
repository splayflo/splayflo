import { t } from "elysia";
import {
  ContractRefSchema,
  ResolvedSettingSchema,
  SegmentationGuidanceSchema,
} from "@/core/llm/contracts/submissionSchema";

const closed = { additionalProperties: false };
const id = t.String({ minLength: 1 });
const hash = t.String({ pattern: "^sha256:[0-9a-f]{64}$" });
const count = t.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER });
const paths = t.Array(id, { minItems: 1 });
const ExistingOutputSchema = t.Object(
  {
    datatype: t.Union([
      t.Literal("text"),
      t.Literal("image"),
      t.Literal("video"),
      t.Literal("audio"),
      t.Literal("model"),
    ]),
    decoder: t.Union([
      t.Object(
        {
          id: t.Union([
            t.Literal("single-image-url"),
            t.Literal("mask-candidates"),
            t.Literal("sdk-text"),
            t.Literal("openrouter-image-base64"),
            t.Literal("video-url"),
            t.Literal("audio-url"),
            t.Literal("sdk-image"),
          ]),
          version: t.Integer({ minimum: 1 }),
          field: t.Optional(id),
        },
        closed
      ),
      t.Object(
        {
          id: t.Literal("model-file"),
          version: t.Literal(1),
          paths,
          override: t.Optional(
            t.Object(
              {
                setting: id,
                equals: t.Union([t.String(), t.Number(), t.Boolean()]),
                paths,
              },
              closed
            )
          ),
          noMatchPath: t.Optional(id),
        },
        closed
      ),
    ]),
    semantic: t.Optional(t.Literal("depth-visualization")),
    encoding: t.Optional(t.Literal("marigold-spectral")),
  },
  closed
);
export const AcceptedOutputSchema = t.Union([
  ExistingOutputSchema,
  t.Object(
    {
      datatype: t.Literal("audio"),
      decoder: t.Object(
        { id: t.Literal("kie-suno-tracks"), version: t.Literal(1) },
        closed
      ),
    },
    closed
  ),
  t.Object(
    {
      datatype: t.Literal("image"),
      decoder: t.Object(
        { id: t.Literal("kie-image-url"), version: t.Literal(1) },
        closed
      ),
    },
    closed
  ),
]);
export const AcceptedProvenanceSchema = t.Object(
  {
    version: t.Literal(1),
    contract: ContractRefSchema,
    modelRef: id,
    operationId: id,
    routePolicy: t.Union([
      t.Object({ kind: t.Literal("exact-endpoint"), endpointId: id }, closed),
      t.Object({ kind: t.Literal("pinned"), provider: id }, closed),
      t.Object(
        {
          kind: t.Literal("reviewed-set"),
          providers: t.Array(id),
          fallbackOrder: t.Array(id),
        },
        closed
      ),
      t.Object({ kind: t.Literal("host-managed-core") }, closed),
    ]),
    resolvedRoute: t.Optional(id),
    output: AcceptedOutputSchema,
    inputs: t.Array(
      t.Object(
        {
          inputKey: id,
          role: t.Union([
            t.Literal("sourceImage"),
            t.Literal("sourceVideo"),
            t.Literal("referenceVideos"),
            t.Literal("references"),
            t.Literal("firstFrame"),
            t.Literal("lastFrame"),
            t.Literal("messageImages"),
            t.Literal("keyframes"),
            t.Literal("prompt"),
            t.Literal("context"),
            t.Literal("cameraPath"),
          ]),
          sha256: t.Optional(hash),
        },
        closed
      )
    ),
    settings: t.Array(ResolvedSettingSchema),
    media: t.Array(
      t.Object(
        {
          sha256: hash,
          mime: id,
          bytes: count,
          width: t.Integer({ minimum: 1 }),
          height: t.Integer({ minimum: 1 }),
          alpha: t.Optional(t.Boolean()),
          conversions: t.Array(
            t.Object(
              { id: t.Literal("webp-to-png"), version: t.Literal(1) },
              closed
            )
          ),
        },
        closed
      )
    ),
    requestDigest: hash,
    segmentationGuidance: t.Optional(SegmentationGuidanceSchema),
  },
  closed
);
export const DispatchContractSchema = t.Object(
  { version: t.Literal(1), endpointId: id, output: AcceptedOutputSchema },
  closed
);
