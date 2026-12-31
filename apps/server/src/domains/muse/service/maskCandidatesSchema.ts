import { getSchemaValidator, t } from "elysia";

const closed = { additionalProperties: false };
export const MaskCandidatesSchema = t.Object(
  {
    version: t.Literal(1),
    items: t.Array(
      t.Object(
        {
          index: t.Integer({ minimum: 0, maximum: 31 }),
          hash: t.String({ pattern: "^[0-9a-f]{64}$" }),
          width: t.Integer({ minimum: 1 }),
          height: t.Integer({ minimum: 1 }),
          score: t.Optional(t.Number()),
          box: t.Optional(t.Array(t.Number(), { minItems: 4, maxItems: 4 })),
        },
        closed
      ),
      { maxItems: 32 }
    ),
  },
  closed
);
export const maskCandidatesValidator = getSchemaValidator(
  MaskCandidatesSchema,
  { additionalProperties: false }
);
export type StoredMaskCandidates = typeof MaskCandidatesSchema.static;
export type MaskCandidatesOutcome =
  | { ok: true; candidates: StoredMaskCandidates }
  | {
      ok: false;
      code: "missing" | "not_ready" | "unsupported" | "retryable";
      error: string;
    };
