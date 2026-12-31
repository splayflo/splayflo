import type { HostId } from "@splayflo/models";
import { MOCK_ONLY_CODE } from "@splayflo/wire";
import { type Static, t } from "elysia";
import { SubmissionManifestSchema } from "./contracts/submissionSchema";

export const MAX_REASONING_STEPS = 200;

/**
 * `POST /api/llm/stream` writes a `{"type":"ping"}` line this often while the
 * stream is open, so a model that is silent for a while still sends bytes.
 */
export const STREAM_PING_MS = 10_000;

/** A host appears in the catalog and accepts requests only when this key is set. */
export const HOST_API_KEY_ENV: Readonly<Record<HostId, string>> = {
  vercel: "AI_GATEWAY_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
  fal: "FAL_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  kie: "KIE_API_KEY",
};

export const LlmMessageRoleSchema = t.Union([
  t.Literal("system"),
  t.Literal("user"),
  t.Literal("assistant"),
  t.Literal("tool"),
]);

export const LlmMessageContentSchema = t.Union([
  t.String(),
  t.Array(t.Object({}, { additionalProperties: true })),
  t.Object({}, { additionalProperties: true }),
]);

export const LlmMessageSchema = t.Object(
  {
    role: LlmMessageRoleSchema,
    content: LlmMessageContentSchema,
  },
  { additionalProperties: true }
);

/**
 * Multipart: the request as one JSON part named `fields`, and every image in
 * `messages` as a file part named `images`. An image part in `fields` holds
 * its file's index, `{ type: "image", image: 0 }`. A JSON body with base64
 * images made the browser build and encode the string on its main thread,
 * which froze the canvas for ~400 ms on five 2 MB images.
 */
export const LlmLegacyFieldsSchema = t.Object(
  {
    model: t.String({ minLength: 1 }),
    prompt: t.Optional(t.String()),
    system: t.Optional(t.String()),
    messages: t.Optional(t.Array(LlmMessageSchema, { minItems: 1 })),
    maxTokens: t.Optional(t.Integer({ minimum: 1 })),
    maxOutputTokens: t.Optional(t.Integer({ minimum: 1 })),
    temperature: t.Optional(t.Number({ minimum: 0 })),
    topP: t.Optional(t.Number({ minimum: 0 })),
    frequencyPenalty: t.Optional(t.Number({ minimum: -2, maximum: 2 })),
    presencePenalty: t.Optional(t.Number({ minimum: -2, maximum: 2 })),
    seed: t.Optional(t.Integer({ minimum: 0 })),
    mock: t.Optional(t.Boolean()),
    vaultInstrument: t.Optional(t.String({ minLength: 1 })),
    vaultTf: t.Optional(t.String({ minLength: 1 })),
    vaultReportType: t.Optional(t.String({ minLength: 1 })),
  },
  { additionalProperties: true }
);

export const LlmBodySchema = t.Union([
  t.Object({ fields: LlmLegacyFieldsSchema, images: t.Optional(t.Files()) }),
  t.Object({ fields: SubmissionManifestSchema, files: t.Optional(t.Files()) }),
]);

export type LlmBody = Static<typeof LlmBodySchema>;

export const UsageSchema = t.Object({
  inputTokens: t.Optional(t.Integer({ minimum: 0 })),
  outputTokens: t.Optional(t.Integer({ minimum: 0 })),
  totalTokens: t.Optional(t.Integer({ minimum: 0 })),
});

export const LlmGenerateOkResponseSchema = t.Object(
  {
    text: t.String(),
    finishReason: t.Optional(t.String()),
    usage: t.Optional(UsageSchema),
    providerMetadata: t.Optional(t.Object({}, { additionalProperties: true })),
    response: t.Optional(t.Object({}, { additionalProperties: true })),
  },
  { additionalProperties: true }
);

export const LlmDefaultResponseSchema = t.Object(
  {
    error: t.Optional(t.String()),
  },
  { additionalProperties: true }
);

export type LlmGenerateResponse =
  | Static<typeof LlmGenerateOkResponseSchema>
  | Static<typeof LlmDefaultResponseSchema>;

/**
 * 403 for a mock-only account's call that is not mock. Declared on each
 * route so Elysia's response normaliser keeps `code`.
 */
export const MockOnlyResponseSchema = t.Object({
  code: t.Literal(MOCK_ONLY_CODE),
  error: t.String(),
});

export type MockOnlyResponse = Static<typeof MockOnlyResponseSchema>;
