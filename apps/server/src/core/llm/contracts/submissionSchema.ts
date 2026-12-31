import { CONVERSATION_SESSION_ID_PATTERN } from "@splayflo/wire";
import { t } from "elysia";

const id = t.String({ minLength: 1 });
const finite = t.Number({
  minimum: -Number.MAX_VALUE,
  maximum: Number.MAX_VALUE,
});
const index = t.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER });
const positive = t.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER });
const closed = { additionalProperties: false };
export const SegmentationGuidanceSchema = t.Object(
  {
    points: t.Array(
      t.Object(
        {
          x: index,
          y: index,
          label: t.Union([t.Literal(0), t.Literal(1)]),
          objectId: t.Integer({ minimum: 0, maximum: 31 }),
        },
        closed
      ),
      { maxItems: 512 }
    ),
    boxes: t.Array(
      t.Object(
        {
          xMin: index,
          yMin: index,
          xMax: index,
          yMax: index,
          objectId: t.Integer({ minimum: 0, maximum: 31 }),
        },
        closed
      ),
      { maxItems: 32 }
    ),
  },
  closed
);
export const ContractRefSchema = t.Object(
  {
    contractId: id,
    revision: positive,
    fingerprint: t.String({ pattern: "^sha256:[0-9a-f]{64}$" }),
  },
  closed
);
export const ResolvedSettingSchema = t.Object(
  {
    key: id,
    value: t.Union([t.String(), finite, t.Boolean()]),
    origin: t.Union([
      t.Literal("explicit"),
      t.Literal("operation-default"),
      t.Literal("generated"),
    ]),
  },
  closed
);
export const SubmissionManifestSchema = t.Object(
  {
    version: t.Literal(2),
    action: t.Optional(
      t.Union([t.Literal("findObjects"), t.Literal("replace")])
    ),
    modelRef: id,
    operationId: id,
    outputModality: t.Union([
      t.Literal("text"),
      t.Literal("image"),
      t.Literal("video"),
      t.Literal("audio"),
      t.Literal("model"),
    ]),
    contract: ContractRefSchema,
    mock: t.Boolean(),
    inputs: t.Array(
      t.Union([
        t.Object(
          {
            kind: t.Literal("image"),
            inputKey: id,
            role: t.Union([
              t.Literal("references"),
              t.Literal("sourceImage"),
              t.Literal("firstFrame"),
              t.Literal("lastFrame"),
              t.Literal("messageImages"),
            ]),
            fileIndex: index,
          },
          closed
        ),
        t.Object(
          {
            kind: t.Literal("image"),
            inputKey: id,
            role: t.Literal("keyframes"),
            fileIndex: index,
            time: t.Number({ minimum: 0, maximum: 1 }),
          },
          closed
        ),
        t.Object(
          {
            kind: t.Literal("video"),
            inputKey: id,
            role: t.Union([
              t.Literal("sourceVideo"),
              t.Literal("referenceVideos"),
            ]),
            fileIndex: index,
          },
          closed
        ),
        t.Object(
          {
            kind: t.Literal("text"),
            inputKey: id,
            role: t.Literal("prompt"),
            origin: t.Literal("user"),
            text: id,
          },
          closed
        ),
        t.Object(
          {
            kind: t.Literal("text"),
            inputKey: id,
            role: t.Literal("context"),
            origin: t.Literal("context"),
            text: id,
          },
          closed
        ),
        t.Object(
          {
            kind: t.Literal("text"),
            inputKey: id,
            role: t.Literal("prompt"),
            origin: t.Literal("input"),
            text: id,
            group: t.Object({ key: id, rank: positive, label: id }, closed),
          },
          closed
        ),
        t.Object(
          {
            kind: t.Literal("cameraPath"),
            inputKey: id,
            role: t.Literal("cameraPath"),
            durationSeconds: finite,
            keyframes: t.Array(
              t.Object(
                {
                  time: finite,
                  azimuth: finite,
                  elevation: finite,
                  distance: finite,
                },
                closed
              )
            ),
          },
          closed
        ),
      ])
    ),
    settings: t.Array(ResolvedSettingSchema),
    segmentationGuidance: t.Optional(SegmentationGuidanceSchema),
    conversation: t.Optional(
      t.Object(
        {
          sessionId: t.String({ pattern: CONVERSATION_SESSION_ID_PATTERN }),
          turns: t.Array(
            t.Union([
              t.Object(
                {
                  role: t.Literal("user"),
                  parts: t.Array(
                    t.Union([
                      t.Object({ kind: t.Literal("text"), text: id }, closed),
                      t.Object(
                        { kind: t.Literal("image"), inputKey: id },
                        closed
                      ),
                    ]),
                    { minItems: 1 }
                  ),
                },
                closed
              ),
              t.Object(
                { role: t.Literal("assistant"), text: t.String() },
                closed
              ),
            ]),
            { minItems: 1 }
          ),
        },
        closed
      )
    ),
  },
  closed
);
