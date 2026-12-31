import type { ModelSummary } from "@splayflo/models";
import { llmMockEnabled } from "@splayflo/uikit";
import { useReactFlow } from "@xyflow/react";
import * as React from "react";
import { appendChatMessage } from "@/chatHistory/appendChatMessage";
import { chatHistoryKey } from "@/chatHistory/chatHistoryKey";
import { createEmptyChatHistory } from "@/chatHistory/createEmptyChatHistory";
import { orderChatMessages } from "@/chatHistory/orderChatMessages";
import type {
  ChatRequestFacts,
  ChatUsage,
  FlowChatMessage,
  FlowChatUserMessage,
} from "@/chatHistory/types";
import type { FinishCanvasActivity } from "@/editor/createLeavePreparation";
import { useFlowCanvasId } from "@/editor/FlowCanvasContext";
import { useFlowLeavePreparation } from "@/editor/FlowPersistenceContext";
import { assignPromptBlockIds } from "@/nodes/chat/assignPromptBlockIds";
import { buildChatSubmission } from "@/nodes/chat/buildChatSubmission";
import { chatCacheWarning } from "@/nodes/chat/chatCacheWarning";
import { collectPromptBlocks } from "@/nodes/chat/collectPromptBlocks";
import { UNREADABLE_CONVERSATION } from "@/nodes/chat/constants";
import { mintPromptBlockId } from "@/nodes/chat/mintPromptBlockId";
import { planChatAttachments } from "@/nodes/chat/planChatAttachments";
import { prepareChatImages } from "@/nodes/chat/prepareChatImages";
import { readChatNodeData } from "@/nodes/chat/readChatNodeData";
import { resolveChatSockets } from "@/nodes/chat/resolveChatSockets";
import { storeChatImages } from "@/nodes/chat/storeChatImages";
import type { ChatNodeConfig, ChatSubmission } from "@/nodes/chat/types";
import { modelAccessIssue } from "@/nodes/llm/modelAccessIssue";
import { runTextIteration } from "@/nodes/llm/runTextIteration";
import type { LlmStreamAdapter } from "@/nodes/llm/types";
import { useOptionalCanvasLease } from "@/storage/CanvasLeaseContext";
import { CanvasLeaseReleasedError } from "@/storage/errors";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import { createMemoryHistories } from "@/storage/memory/createMemoryHistories";
import type { CanvasHistories, FlowStorage } from "@/storage/types";
import { useLeaseSettled } from "@/storage/useLeaseSettled";
import {
  $flowChatHistories,
  flowChatHistoryFor,
} from "@/stores/flowChatHistories";
import {
  $flowChatFailures,
  $flowChatStreams,
  appendFlowChatStream,
  beginFlowChatStream,
  type ChatStream,
  clearFlowChatFailure,
  endFlowChatStream,
  isFlowChatStreamStopped,
  recordFlowChatFailure,
  stopFlowChatStream,
} from "@/stores/flowChatStreams";
import { $flowLlmCompletions } from "@/stores/flowLlmCompletions";
import { ABORTED_ERROR } from "@/stores/flowNodeRunners";
import { $flowRuns } from "@/stores/flowRuns";
import {
  $modelCatalog,
  $modelCatalogRefresh,
  modelCatalogModels,
} from "@/stores/modelCatalog";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";

export type ChatSendOutcome =
  | { kind: "sent" }
  | { kind: "refused"; error: string }
  | {
      kind: "confirm";
      /** The last request's input tokens, which this send resends without the cache. */
      tokens: number;
      /** Sends the same submission; rejects with the refusal's text when it cannot. */
      send(): Promise<void>;
    };

/** Where this hook's read of the stored conversation stands. */
export type ChatLoadStatus = "loading" | "present" | "absent" | "unreadable";

export type ChatConversation = {
  /** Send and Retry wait for "present" or "absent": a request built before the read would leave out the earlier turns. */
  status: ChatLoadStatus;
  ordered: readonly FlowChatMessage[];
  streaming: ChatStream | null;
  /** This tab's errors, by the user message whose reply failed. */
  failures: ReadonlyMap<string, string>;
  /** Resolves once the message is stored and its reply is under way; the reply streams on its own. */
  send(text: string): Promise<ChatSendOutcome>;
  stop(): void;
  /** Sends the history up to `messageId` again; its reply lands after that message. */
  retry(messageId: string, observedTurn?: string): Promise<void>;
};

const EMPTY_ORDERED: readonly FlowChatMessage[] = [];
const EMPTY_FAILURES: ReadonlyMap<string, string> = new Map();
const STREAMING_REFUSAL = "Wait for the reply to finish, or stop it";
const EMPTY_MESSAGE_REFUSAL = "Write a message first";
const LOADING_REFUSAL = "The conversation is still loading";
/** As on generate nodes: a wired Context that carries nothing is never sent as none. */
const EMPTY_CONTEXT_REFUSAL = "Context produced nothing";

type Accepted = Extract<ChatSubmission, { ok: true }>;

function submissionIssue(submission: Accepted) {
  if (submission.body.manifest.mock !== llmMockEnabled()) {
    return "Mock LLM changed. Review the message and send it again.";
  }
  return modelAccessIssue(
    $modelCatalog.get(),
    "text",
    submission.facts.modelRef,
    submission.facts.operationId
  );
}

/** What a request holds from the moment it starts: the node outlives the component that sent it. */
type RequestScope = {
  nodeId: string;
  canvasId: string;
  histories: CanvasHistories;
  media: FlowStorage["media"];
  streamAdapter: LlmStreamAdapter;
};

function refused(error: string): { kind: "refused"; error: string } {
  return { kind: "refused", error };
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message !== ""
    ? error.message
    : fallback;
}

function orderedNow(scope: RequestScope): readonly FlowChatMessage[] {
  const record = flowChatHistoryFor(scope.canvasId, scope.nodeId);
  return record ? orderChatMessages(record) : EMPTY_ORDERED;
}

function catalogModel(modelRef: string): ModelSummary | undefined {
  return modelCatalogModels().find(
    (model) => model.id === modelRef && model.outputModality === "text"
  );
}

async function storeReply(
  scope: RequestScope,
  reply: {
    turnId?: string;
    replyTo: string;
    text: string;
    status: "complete" | "stopped";
    request: ChatRequestFacts;
    usage?: ChatUsage;
  }
): Promise<void> {
  const now = Date.now();
  await scope.histories.update("chat", scope.nodeId, (current) => {
    const base =
      current ?? createEmptyChatHistory(scope.canvasId, scope.nodeId, now);
    // Read in the record's queue, so the ids are the conversation's as stored.
    const knownIds = new Set(
      collectPromptBlocks(orderChatMessages(base)).map(({ id }) => id)
    );
    return appendChatMessage(
      base,
      {
        id: reply.turnId ?? crypto.randomUUID(),
        createdAt: now,
        role: "assistant",
        replyTo: reply.replyTo,
        text: assignPromptBlockIds(reply.text, knownIds, mintPromptBlockId),
        status: reply.status,
        request: reply.request,
        ...(reply.usage ? { usage: reply.usage } : {}),
      },
      now
    ).record;
  });
}

/**
 * Streams one reply and stores it. Runs detached: nothing here belongs to a
 * component. Stop stores the partial reply; an abort without the stop mark
 * (the node deleted, the editor gone) stores nothing; any other failure
 * stores nothing and is recorded for this tab.
 */
async function streamReply(
  scope: RequestScope,
  submission: Accepted,
  replyTo: string,
  controller: AbortController,
  observedTurn?: string
): Promise<Error | undefined> {
  const turnId = crypto.randomUUID();
  try {
    const issue = submissionIssue(submission);
    if (issue) {
      recordFlowChatFailure(scope.nodeId, replyTo, issue);
      return new Error(issue);
    }
    const result = await runTextIteration({
      body: {
        ...submission.body,
        chatTarget: {
          canvasId: scope.canvasId,
          messageId: replyTo,
          turnId,
          observedTurn,
        },
      },
      signal: controller.signal,
      streamAdapter: scope.streamAdapter,
      onDelta: (delta, channel) =>
        appendFlowChatStream(
          scope.nodeId,
          channel === "text" ? { text: delta } : { reasoning: delta }
        ),
    });
    if (result.ok) {
      await storeReply(scope, {
        replyTo,
        text: result.text,
        turnId: result.chatTurnId ?? turnId,
        status: "complete",
        request: submission.facts,
        ...(result.usage ? { usage: result.usage } : {}),
      });
    } else if (result.error === ABORTED_ERROR) {
      if (isFlowChatStreamStopped(scope.nodeId)) {
        await storeReply(scope, {
          replyTo,
          text: result.text,
          status: "stopped",
          turnId,
          request: submission.facts,
        });
      }
    } else {
      recordFlowChatFailure(scope.nodeId, replyTo, result.error);
      if (result.reason === "contract_changed") {
        $modelCatalogRefresh.set($modelCatalogRefresh.get() + 1);
      }
      return new Error(
        "The Chat reply failed. Check the conversation before updating."
      );
    }
  } catch (error) {
    console.error("flow: the chat reply could not be stored", error);
    recordFlowChatFailure(
      scope.nodeId,
      replyTo,
      messageOf(error, "Could not save the reply")
    );
    return new Error(
      "Could not save the Chat reply. Check the conversation before updating."
    );
  } finally {
    endFlowChatStream(scope.nodeId);
  }
  return;
}

/** Keeps the activity open after Send returns and the reply streams on its own. */
function trackChatReply(finish: FinishCanvasActivity | undefined) {
  let streaming = false;
  return {
    follow(reply: Promise<Error | undefined>) {
      streaming = true;
      reply.then(
        (failure) => finish?.(failure),
        (error: unknown) => {
          console.error("flow: the Chat reply failed", error);
          finish?.(
            new Error(
              "The Chat reply could not finish. Check the conversation before updating."
            )
          );
        }
      );
    },
    end(failure?: Error) {
      if (!streaming) {
        finish?.(failure);
      }
    },
  };
}

/**
 * The conversation of one chat node: the stored messages in order, the reply
 * streaming in this tab, and send, stop and retry. A request runs detached and
 * keeps the lease's histories it started with; its controller lives in
 * `flowChatStreams`, so the component that sent it may unmount.
 */
export function useChatConversation(
  nodeId: string,
  config: ChatNodeConfig<string>
): ChatConversation {
  const canvasId = useFlowCanvasId();
  const preparation = useFlowLeavePreparation();
  const reactFlow = useReactFlow();
  const { media } = useFlowStorage();
  const lease = useOptionalCanvasLease();
  const settled = useLeaseSettled();
  const histories = React.useMemo(
    () => lease?.histories ?? createMemoryHistories(canvasId),
    [canvasId, lease]
  );
  const configRef = React.useRef(config);
  configRef.current = config;
  // A send still reading its inputs, before its stream entry exists.
  const busyRef = React.useRef(false);
  const [status, setStatus] = React.useState<ChatLoadStatus>("loading");
  // Read by send and retry, which must not close over a stale status.
  const statusRef = React.useRef<ChatLoadStatus>("loading");
  const showStatus = React.useCallback((next: ChatLoadStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  React.useEffect(() => {
    showStatus("loading");
    if (!settled) {
      return;
    }
    let active = true;
    histories.hydrate("chat", nodeId).then(
      (read) => {
        if (active) {
          showStatus(read.kind);
        }
      },
      (error) => {
        // A released lease is the editor closing, not a failed read.
        if (!active || error instanceof CanvasLeaseReleasedError) {
          return;
        }
        console.error("flow: the conversation could not be read", error);
        showStatus("unreadable");
      }
    );
    return () => {
      active = false;
    };
  }, [histories, nodeId, settled, showStatus]);

  /** Why a request cannot be built from the stored conversation now, or null. */
  const loadRefusal = React.useCallback((): string | null => {
    if (statusRef.current === "loading") {
      return LOADING_REFUSAL;
    }
    return statusRef.current === "unreadable" ? UNREADABLE_CONVERSATION : null;
  }, []);

  const record = useStoreSlice(
    $flowChatHistories,
    (all) => all[chatHistoryKey(canvasId, nodeId)] ?? null
  );
  const ordered = React.useMemo(
    () => (record ? orderChatMessages(record) : EMPTY_ORDERED),
    [record]
  );
  const streaming = useStoreSlice(
    $flowChatStreams,
    (all) => all.get(nodeId) ?? null
  );
  const failures = useStoreSlice(
    $flowChatFailures,
    (all) => all.get(nodeId) ?? EMPTY_FAILURES
  );

  const scopeNow = React.useCallback(
    (): RequestScope => ({
      nodeId,
      canvasId,
      histories,
      media,
      streamAdapter: configRef.current.streamAdapter,
    }),
    [canvasId, histories, media, nodeId]
  );

  /** The node's model, settings and Context, and its wired inputs, read now. */
  const readNode = React.useCallback(() => {
    const current = configRef.current;
    const data = readChatNodeData(reactFlow.getNode(nodeId)?.data);
    const sockets = resolveChatSockets({
      nodeId,
      handles: current.handles,
      nodes: reactFlow.getNodes().map((node) => ({
        id: node.id,
        type: node.type,
        data: node.data,
      })),
      edges: reactFlow.getEdges(),
      runs: $flowRuns.get(),
      completions: $flowLlmCompletions.get(),
      handleDatatypes: current.handleDatatypes,
      resolveSourcePayload: current.resolveSourcePayload,
      ...(current.resolveDatatype === undefined
        ? {}
        : { resolveDatatype: current.resolveDatatype }),
    });
    return {
      data,
      model: catalogModel(data.modelRef),
      wired: sockets.wired,
      // "" only for a wired Context that carries nothing (`resolveChatSockets`).
      emptyContext: sockets.context === "",
      context: sockets.context ?? data.contextPrompt,
    };
  }, [nodeId, reactFlow]);

  /** Stores the message, then streams its reply detached. */
  const deliver = React.useCallback(
    async (
      scope: RequestScope,
      userMessage: Omit<FlowChatUserMessage, "number">,
      copies: ReadonlyMap<string, Blob>,
      submission: Accepted,
      onReply: (reply: Promise<Error | undefined>) => void
    ): Promise<ChatSendOutcome> => {
      if ($flowChatStreams.get().has(scope.nodeId)) {
        return refused(STREAMING_REFUSAL);
      }
      // A confirmation can outlive the catalog under which it was built.
      const issue = submissionIssue(submission);
      if (issue) {
        return refused(issue);
      }
      const controller = new AbortController();
      // The entry goes first: it is the guard against a second send, and the
      // message never shows "No reply" between its store and its stream.
      beginFlowChatStream(scope.nodeId, userMessage.id, controller, Date.now());
      try {
        await storeChatImages(copies, scope.media.put);
        await scope.histories.update("chat", scope.nodeId, (current) => {
          const now = Date.now();
          return appendChatMessage(
            current ??
              createEmptyChatHistory(scope.canvasId, scope.nodeId, now),
            userMessage,
            now
          ).record;
        });
      } catch (error) {
        endFlowChatStream(scope.nodeId);
        console.error("flow: the chat message could not be stored", error);
        return refused(messageOf(error, "Could not save the message"));
      }
      const changed = submissionIssue(submission);
      if (changed) {
        recordFlowChatFailure(scope.nodeId, userMessage.id, changed);
        endFlowChatStream(scope.nodeId);
        return refused(changed);
      }
      onReply(streamReply(scope, submission, userMessage.id, controller));
      return { kind: "sent" };
    },
    []
  );

  const send = React.useCallback(
    async (text: string): Promise<ChatSendOutcome> => {
      if (busyRef.current || $flowChatStreams.get().has(nodeId)) {
        return refused(STREAMING_REFUSAL);
      }
      const notLoaded = loadRefusal();
      if (notLoaded !== null) {
        return refused(notLoaded);
      }
      const finish = preparation?.begin("the Chat request");
      if (finish === null) {
        return refused(
          "Wait for the canvas update or cancel it before sending."
        );
      }
      const activity = trackChatReply(finish);
      busyRef.current = true;
      try {
        const scope = scopeNow();
        const { data, model, wired, context, emptyContext } = readNode();
        if (model === undefined) {
          return refused(`${data.modelRef} is not in the model list`);
        }
        if (emptyContext) {
          return refused(EMPTY_CONTEXT_REFUSAL);
        }
        const ordered = orderedNow(scope);
        const planned = planChatAttachments(wired, ordered);
        if (text.trim() === "" && planned.length === 0) {
          return refused(EMPTY_MESSAGE_REFUSAL);
        }
        const mock = llmMockEnabled();
        const images = await prepareChatImages(planned, scope.media.get);
        if ("error" in images) {
          activity.end(new Error(images.error));
          return refused(images.error);
        }
        const now = Date.now();
        const userMessage: Omit<FlowChatUserMessage, "number"> = {
          id: crypto.randomUUID(),
          createdAt: now,
          role: "user",
          text,
          attachments: images.attachments,
        };
        const record = flowChatHistoryFor(canvasId, nodeId);
        const provisional: readonly FlowChatMessage[] = [
          ...ordered,
          { ...userMessage, number: record?.nextVersionNumber ?? 1 },
        ];
        const submission = await buildChatSubmission({
          model,
          ordered: provisional,
          upTo: userMessage.id,
          context,
          settings: data.settings,
          sessionId: nodeId,
          mock,
          now,
          getMedia: async (hash) =>
            images.copies.get(hash) ?? (await scope.media.get(hash)),
        });
        if (!submission.ok) {
          activity.end(new Error(submission.error));
          return refused(submission.error);
        }
        const changed = submissionIssue(submission);
        if (changed) {
          activity.end(new Error(changed));
          return refused(changed);
        }
        const tokens = chatCacheWarning(ordered, submission.facts.cacheKey);
        if (tokens !== null) {
          activity.end(
            new Error(
              "Confirm or cancel the pending Chat send before updating."
            )
          );
          return {
            kind: "confirm",
            tokens,
            send: async () => {
              const finishConfirmed = preparation?.begin("the Chat request");
              if (finishConfirmed === null) {
                throw new Error(
                  "Wait for the canvas update or cancel it before sending."
                );
              }
              const activity = trackChatReply(finishConfirmed);
              try {
                const outcome = await deliver(
                  scope,
                  userMessage,
                  images.copies,
                  submission,
                  activity.follow
                );
                if (outcome.kind === "refused") {
                  const error = new Error(outcome.error);
                  activity.end(error);
                  throw error;
                }
              } finally {
                activity.end();
              }
            },
          };
        }
        const delivered = await deliver(
          scope,
          userMessage,
          images.copies,
          submission,
          activity.follow
        );
        if (delivered.kind === "refused") {
          activity.end(new Error(delivered.error));
        }
        return delivered;
      } finally {
        busyRef.current = false;
        activity.end();
      }
    },
    [canvasId, deliver, loadRefusal, nodeId, preparation, readNode, scopeNow]
  );

  const retry = React.useCallback(
    async (messageId: string, observedTurn?: string): Promise<void> => {
      if (busyRef.current || $flowChatStreams.get().has(nodeId)) {
        return;
      }
      const notLoaded = loadRefusal();
      if (notLoaded !== null) {
        recordFlowChatFailure(nodeId, messageId, notLoaded);
        return;
      }
      const finish = preparation?.begin("the Chat reply");
      if (finish === null) {
        return;
      }
      const activity = trackChatReply(finish);
      busyRef.current = true;
      try {
        const scope = scopeNow();
        const ordered = orderedNow(scope);
        if (
          !ordered.some(
            (message) => message.id === messageId && message.role === "user"
          )
        ) {
          return;
        }
        clearFlowChatFailure(nodeId, messageId);
        const { data, model, context, emptyContext } = readNode();
        if (model === undefined) {
          recordFlowChatFailure(
            nodeId,
            messageId,
            `${data.modelRef} is not in the model list`
          );
          return;
        }
        if (emptyContext) {
          recordFlowChatFailure(nodeId, messageId, EMPTY_CONTEXT_REFUSAL);
          return;
        }
        const submission = await buildChatSubmission({
          model,
          ordered,
          upTo: messageId,
          context,
          settings: data.settings,
          sessionId: nodeId,
          mock: llmMockEnabled(),
          now: Date.now(),
          getMedia: scope.media.get,
        });
        if (!submission.ok) {
          recordFlowChatFailure(nodeId, messageId, submission.error);
          activity.end(new Error(submission.error));
          return;
        }
        if ($flowChatStreams.get().has(nodeId)) {
          return;
        }
        const controller = new AbortController();
        beginFlowChatStream(nodeId, messageId, controller, Date.now());
        activity.follow(
          streamReply(scope, submission, messageId, controller, observedTurn)
        );
      } finally {
        busyRef.current = false;
        activity.end();
      }
    },
    [loadRefusal, nodeId, preparation, readNode, scopeNow]
  );

  const stop = React.useCallback(() => stopFlowChatStream(nodeId), [nodeId]);

  return { status, ordered, streaming, failures, send, stop, retry };
}
