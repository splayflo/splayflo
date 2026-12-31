import { appendChatMessage } from "./chatHistory/appendChatMessage";
import { createEmptyChatHistory } from "./chatHistory/createEmptyChatHistory";
import { isFlowChatHistoryRecord } from "./chatHistory/isFlowChatHistoryRecord";
import { orderChatMessages } from "./chatHistory/orderChatMessages";
import type * as Contract from "./headless.d";
import { assignPromptBlockIds } from "./nodes/chat/assignPromptBlockIds";
import { buildChatSubmission } from "./nodes/chat/buildChatSubmission";
import { chatCacheWarning } from "./nodes/chat/chatCacheWarning";
import { collectPromptBlocks } from "./nodes/chat/collectPromptBlocks";
import { mintPromptBlockId } from "./nodes/chat/mintPromptBlockId";
import { planChatAttachments } from "./nodes/chat/planChatAttachments";
import { prepareChatImages } from "./nodes/chat/prepareChatImages";
import { readChatNodeData } from "./nodes/chat/readChatNodeData";
import { runTextIteration } from "./nodes/llm/runTextIteration";

export const planChatTurn: typeof Contract.planChatTurn = async (args) => {
  if (args.history !== null && !isFlowChatHistoryRecord(args.history)) {
    return { ok: false, error: "Unreadable conversation" };
  }
  const ordered = args.history ? orderChatMessages(args.history) : [];
  const data = readChatNodeData(args.data);
  if (data.modelRef !== args.model.id) {
    return { ok: false, error: "Choose the current Chat model" };
  }
  if (
    args.retry &&
    !ordered.some((m) => m.id === args.retry && m.role === "user")
  ) {
    return { ok: false, error: "Unknown user message" };
  }
  const planned = args.retry ? [] : planChatAttachments(args.wired, ordered);
  if (!(args.retry || args.text.trim() || planned.length)) {
    return { ok: false, error: "Write a message first" };
  }
  const images = await prepareChatImages(
    planned,
    args.io.getMedia,
    args.io.scale
  );
  if ("error" in images) {
    return { ok: false, error: images.error };
  }
  const user = {
    role: "user" as const,
    id: args.userId,
    createdAt: args.now,
    text: args.text,
    attachments: images.attachments,
  };
  const replyTo = args.retry ?? user.id;
  const result = await buildChatSubmission({
    model: args.model,
    ordered: args.retry
      ? ordered
      : [...ordered, { ...user, number: args.history?.nextVersionNumber ?? 1 }],
    upTo: replyTo,
    context: args.context,
    settings: data.settings,
    sessionId: args.nodeId,
    mock: args.mock,
    now: args.now,
    getMedia: async (id) =>
      images.copies.get(id) ?? (await args.io.getMedia(id)),
  });
  if (!result.ok) {
    return result;
  }
  return {
    ...result,
    replyTo,
    copies: images.copies,
    ...(args.retry ? {} : { user }),
    cacheWarningTokens: chatCacheWarning(ordered, result.facts.cacheKey),
  };
};

export const storeChatTurn: typeof Contract.storeChatTurn = (
  canvasId,
  nodeId,
  current,
  message,
  now
) => {
  const base = current ?? createEmptyChatHistory(canvasId, nodeId, now);
  if (
    !isFlowChatHistoryRecord(base) ||
    base.versions.some((v) => v.id === message.id)
  ) {
    return null;
  }
  if (message.role === "assistant") {
    if (
      !base.versions.some((v) => v.id === message.replyTo && v.role === "user")
    ) {
      return null;
    }
    const known = new Set(
      collectPromptBlocks(orderChatMessages(base)).map((b) => b.id)
    );
    return appendChatMessage(
      base,
      {
        ...message,
        text: assignPromptBlockIds(message.text, known, mintPromptBlockId),
      },
      now
    ).record;
  }
  return appendChatMessage(base, message, now).record;
};
export const readChatReply: typeof Contract.readChatReply = async (
  prepared,
  signal,
  dispatch,
  onText
) => {
  const result = await runTextIteration({
    body: prepared.body,
    signal,
    onDelta: (s, c) => {
      if (c === "text") {
        onText(s);
      }
    },
    streamAdapter: async () => {
      const response = await dispatch();
      if (!(response.ok && response.body)) {
        return {
          ok: false,
          error: `Chat admission or streaming failed (${response.status})`,
        };
      }
      const reader = response.body.getReader(),
        decoder = new TextDecoder();
      const abort = () => {
        reader.cancel().catch(() => undefined);
      };
      if (signal.aborted) {
        abort();
      } else {
        signal.addEventListener("abort", abort, { once: true });
      }
      const stream = new ReadableStream<string>({
        async pull(controller) {
          try {
            const next = await reader.read();
            if (next.done) {
              signal.removeEventListener("abort", abort);
              const rest = decoder.decode();
              if (rest) {
                controller.enqueue(rest);
              }
              controller.close();
            } else {
              controller.enqueue(decoder.decode(next.value, { stream: true }));
            }
          } catch (e) {
            signal.removeEventListener("abort", abort);
            controller.error(e);
          }
        },
        cancel: abort,
      });
      return { ok: true, stream, mock: prepared.body.manifest.mock };
    },
  });
  if (result.ok) {
    return { status: "complete", text: result.text, usage: result.usage };
  }
  return signal.aborted
    ? { status: "stopped", text: result.text }
    : { status: "failed", error: result.error };
};
