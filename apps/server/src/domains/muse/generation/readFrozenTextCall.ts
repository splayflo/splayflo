import { isDeepStrictEqual } from "node:util";
import type { HostId, RoutePolicy } from "@splayflo/models";
import type { SubmissionManifest } from "@splayflo/wire";
import { type ModelMessage, modelMessageSchema } from "ai";
import { isAnthropicEffort } from "@/core/llm/contracts/isAnthropicEffort";
import { isOpenAiEffort } from "@/core/llm/contracts/isOpenAiEffort";
import type { TextRequest } from "@/core/llm/types";
import { isRecord } from "@/types/typeguards/isRecord";

const NUMERIC_FIELDS = [
  "maxOutputTokens",
  "temperature",
  "topP",
  "frequencyPenalty",
  "presencePenalty",
  "seed",
] satisfies (keyof TextRequest)[];

/** Decode the serialized SDK request; the current catalog never composes it. */
export function readFrozenTextCall(
  value: unknown,
  model: string,
  host: HostId,
  policy: RoutePolicy,
  manifest: SubmissionManifest
): { kind: "sdk-text"; request: TextRequest } | null {
  if (
    !isRecord(value) ||
    value.kind !== "sdk-text" ||
    !isRecord(value.request) ||
    host === "fal" ||
    policy.kind === "exact-endpoint"
  ) {
    return null;
  }

  const request = value.request;
  const { contractRoute, messages, prompt, system } = request;
  if (
    request.model !== model ||
    !isRecord(contractRoute) ||
    contractRoute.host !== host ||
    !isDeepStrictEqual(contractRoute.policy, policy) ||
    typeof contractRoute.acceptsImages !== "boolean" ||
    Object.keys(contractRoute).some(
      (key) =>
        ![
          "host",
          "policy",
          "acceptsImages",
          "effort",
          "openaiEffort",
          "conversation",
        ].includes(key)
    ) ||
    Object.keys(request).some(
      (key) =>
        ![
          "model",
          "contractRoute",
          "messages",
          "prompt",
          "system",
          ...NUMERIC_FIELDS,
        ].includes(key)
    ) ||
    (prompt !== undefined && typeof prompt !== "string") ||
    (system !== undefined && typeof system !== "string") ||
    (messages !== undefined && prompt !== undefined)
  ) {
    return null;
  }

  const { effort, openaiEffort, conversation, acceptsImages } = contractRoute;
  if (
    (effort !== undefined &&
      (host !== "anthropic" || !isAnthropicEffort(effort))) ||
    (openaiEffort !== undefined &&
      (host === "anthropic" ||
        !model.startsWith("openai/") ||
        !isOpenAiEffort(openaiEffort))) ||
    !isDeepStrictEqual(
      conversation,
      manifest.conversation && { sessionId: manifest.conversation.sessionId }
    )
  ) {
    return null;
  }

  const restored: TextRequest = {
    model,
    contractRoute: {
      host,
      policy,
      acceptsImages,
      ...(effort === undefined ? {} : { effort }),
      ...(openaiEffort === undefined ? {} : { openaiEffort }),
      ...(manifest.conversation
        ? { conversation: { sessionId: manifest.conversation.sessionId } }
        : {}),
    },
    ...(prompt === undefined ? {} : { prompt }),
    ...(system === undefined ? {} : { system }),
  };
  for (const key of NUMERIC_FIELDS) {
    const number = request[key];
    if (number !== undefined) {
      if (typeof number !== "number" || !Number.isFinite(number)) {
        return null;
      }
      restored[key] = number;
    }
  }
  if (messages !== undefined) {
    if (!(Array.isArray(messages) && messages.length)) {
      return null;
    }
    const checked: ModelMessage[] = [];
    for (const message of messages) {
      const parsed = modelMessageSchema.safeParse(message);
      if (!(parsed.success && isDeepStrictEqual(parsed.data, message))) {
        return null;
      }
      checked.push(parsed.data);
    }
    restored.messages = checked;
  }
  return { kind: value.kind, request: restored };
}
