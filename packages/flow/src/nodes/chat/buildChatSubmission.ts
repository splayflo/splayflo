import {
  type InventoryConnection,
  type ModelSummary,
  type ResolvedSetting,
  resolveOperation,
  type SettingDomain,
} from "@splayflo/models";
import {
  type ConversationTurn,
  isSubmissionManifest,
  MAX_REQUEST_BODY_BYTES,
  type SubmissionInput,
  type SubmissionManifest,
} from "@splayflo/wire";
import type { FlowChatMessage } from "@/chatHistory/types";
import { requestBodyTooLarge } from "@/nodes/llm/requestBodyTooLarge";
import { buildChatTurns } from "./buildChatTurns";
import { chatCacheKey } from "./chatCacheKey";
import { chatOperation } from "./chatOperation";
import { chatSystemText } from "./chatSystemText";
import type { ChatSubmission } from "./types";

const CONTEXT_INPUT_KEY = "authored:context";

/**
 * The text of the message being sent, as admission reads it: the text parts
 * of the user turns after the last reply that has text.
 */
function trailingUserText(turns: readonly ConversationTurn[]): string {
  const texts: string[] = [];
  for (const turn of turns) {
    if (turn.role === "assistant") {
      if (turn.text.trim()) {
        texts.length = 0;
      }
      continue;
    }
    for (const part of turn.parts) {
      if (part.kind === "text") {
        texts.push(part.text);
      }
    }
  }
  return texts.join("\n");
}

/**
 * The v2 body a chat send posts to `/api/llm/stream`, or why it cannot be
 * sent. Nothing is stored or sent on a refusal; the caller decides that.
 */
export async function buildChatSubmission(args: {
  model: ModelSummary;
  ordered: readonly FlowChatMessage[];
  upTo: string;
  context: string;
  settings: Readonly<Record<string, string>>;
  sessionId: string;
  mock: boolean;
  now: number;
  /** The send's unstored copies first, then the media store. */
  getMedia(hash: string): Promise<Blob | undefined>;
}): Promise<ChatSubmission> {
  const operation = chatOperation(args.model);
  const projection = args.model.operationProjection;
  if (
    !(operation && projection) ||
    operation.textPolicy.kind !== "messages" ||
    operation.textPolicy.conversation === undefined
  ) {
    return {
      ok: false,
      error: `${args.model.name} can't hold a conversation.`,
    };
  }
  const { turns, images } = buildChatTurns(args.ordered, args.upTo);
  if (images.length > 0 && operation.inputs.messageImages === undefined) {
    return {
      ok: false,
      error: `${args.model.name} can't read the images in this conversation.`,
    };
  }

  const files: Blob[] = [];
  const fileByAsset = new Map<string, { blob: Blob; fileIndex: number }>();
  const imageInputs: SubmissionInput[] = [];
  const connections: InventoryConnection[] = [];
  for (const { inputKey, media } of images) {
    let file = fileByAsset.get(media.assetId);
    if (file === undefined) {
      let blob: Blob | undefined;
      try {
        blob = await args.getMedia(media.assetId);
      } catch {
        return {
          ok: false,
          error: "An image in this conversation could not be read",
        };
      }
      if (!blob) {
        return {
          ok: false,
          error: "An image in this conversation is no longer stored",
        };
      }
      file = { blob, fileIndex: files.length };
      fileByAsset.set(media.assetId, file);
      files.push(blob);
    }
    const { blob, fileIndex } = file;
    imageInputs.push({
      kind: "image",
      inputKey,
      role: "messageImages",
      fileIndex,
    });
    connections.push({
      inputKey,
      intent: { kind: "automatic" },
      datatype: "image",
      shape: "scalar",
      materialization: "resolved",
      values: [
        {
          valueKey: inputKey,
          datatype: "image",
          imageFacts: {
            mime: media.mime,
            bytes: blob.size,
            ...(media.kind === "image" || media.kind === "video"
              ? { width: media.width, height: media.height }
              : {}),
          },
        },
      ],
    });
  }

  const settings = Object.entries(args.settings).flatMap<ResolvedSetting>(
    ([key, value]) => {
      const domain: SettingDomain | undefined = operation.settings[key];
      return domain?.type === "string" && domain.values?.includes(value)
        ? [{ key, value, origin: "explicit" }]
        : [];
    }
  );
  const system = chatSystemText(args.context);
  const plan = resolveOperation(
    {
      lookupApprovedModel: (ref) =>
        ref === projection.modelRef ? projection : undefined,
    },
    {
      modelRef: args.model.id,
      outputModality: "text",
      user: trailingUserText(turns),
      context: system,
      settings,
      connections,
    }
  );
  if (plan.state !== "ready") {
    return {
      ok: false,
      error: plan.issues.map((issue) => issue.message).join(" "),
    };
  }

  const manifest: SubmissionManifest = {
    version: 2,
    modelRef: plan.modelRef,
    operationId: plan.operationId,
    outputModality: "text",
    contract: plan.contract,
    mock: args.mock,
    inputs: [
      {
        kind: "text",
        inputKey: CONTEXT_INPUT_KEY,
        role: "context",
        origin: "context",
        text: system,
      },
      ...imageInputs,
    ],
    settings: plan.settings,
    conversation: { sessionId: args.sessionId, turns },
  };
  if (!isSubmissionManifest(manifest)) {
    console.error("The chat built a manifest the wire refuses", manifest);
    return { ok: false, error: "Could not build the request" };
  }
  const cap = operation.constraints.request.maxBytes;
  if (
    requestBodyTooLarge(
      manifest,
      files.map((file) => file.size),
      cap.kind === "known" ? cap.value : MAX_REQUEST_BODY_BYTES
    )
  ) {
    const count = images.length;
    return {
      ok: false,
      error: `This conversation holds too many images to send (${count} ${count === 1 ? "image" : "images"}). Start a new chat.`,
    };
  }
  return {
    ok: true,
    body: { version: 2, manifest, files },
    facts: {
      modelRef: plan.modelRef,
      operationId: plan.operationId,
      startedAt: args.now,
      cacheKey: chatCacheKey({
        modelRef: plan.modelRef,
        operationId: plan.operationId,
        system,
      }),
      caching:
        operation.textPolicy.conversation.caching.kind === "explicit"
          ? "explicit-1h"
          : "implicit",
    },
  };
}
