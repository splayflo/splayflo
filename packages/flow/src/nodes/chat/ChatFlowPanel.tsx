import { useStore } from "@nanostores/react";
import {
  DEFAULT_MODEL_FILTERS,
  DEFAULT_MODEL_SORT,
  type ModelFilterState,
  type ModelSortKey,
  type ModelSummary,
} from "@splayflo/models";
import {
  type ChatBlockView,
  ChatModelTrigger,
  ChatPanel,
  type ChatPanelProps,
  ChatSettingMenu,
  DockedPanel,
  ExpandableTextarea,
  ModelPicker,
  type ModelRowState,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@splayflo/uikit";
import { useNodesData, useReactFlow } from "@xyflow/react";
import * as React from "react";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { fieldScope } from "@/canvasHistory/scopePresets";
import { useFlowCanvasId } from "@/editor/FlowCanvasContext";
import {
  useCanvasWriterStatus,
  useFlowLeavePreparation,
  useStrictNodeDataWrite,
} from "@/editor/FlowPersistenceContext";
import { canOfferSamples } from "@/nodes/llm/canOfferSamples";
import { formatInputLabel } from "@/nodes/llm/formatInputLabel/formatInputLabel";
import { modelAccessIssue } from "@/nodes/llm/modelAccessIssue";
import { modelRecoveryAction } from "@/nodes/llm/modelRecoveryAction";
import { SETTING_HINTS } from "@/nodes/llm/settings/constants";
import { FIELD_LABEL_CLASS } from "@/nodes/llm/settings/fieldLabelClass";
import { orderSettingOptions } from "@/nodes/llm/settings/orderSettingOptions";
import { usePromptBinding } from "@/nodes/llm/usePromptBinding/usePromptBinding";
import type { FlowNodePanelProps } from "@/registry/types";
import { $modelCatalog } from "@/stores/modelCatalog";
import { cn } from "@/utils/cn";
import { chatMessageViewModels } from "./chatMessageViewModels";
import { chatMeter } from "./chatMeter";
import { chatModels } from "./chatModels";
import { chatOperation } from "./chatOperation";
import { collectPromptBlocks } from "./collectPromptBlocks";
import { UNREADABLE_CONVERSATION } from "./constants";
import { formatChatMeter } from "./formatChatMeter";
import { formatChatTokens } from "./formatChatTokens";
import { planChatAttachments } from "./planChatAttachments";
import { readChatNodeData } from "./readChatNodeData";
import type { ChatNodeConfig } from "./types";
import { useChatConversation } from "./useChatConversation/useChatConversation";
import { useChatDraft } from "./useChatDraft/useChatDraft";
import { useChatSockets } from "./useChatSockets/useChatSockets";
import { useLinkedBlockIds } from "./useLinkedBlockIds/useLinkedBlockIds";
import { usePromptOnCanvas } from "./usePromptOnCanvas";
import { useSharedChatTurn } from "./useSharedChatTurn";

/** A wired Context reads as not editable, as on generate nodes. */
const WIRED_TEXTAREA_CLASS =
  "border-dashed border-glass-inset-border bg-glass-inset-bg/60 text-muted-foreground italic";

const MINUTE_MS = 60_000;

const IMAGES_UNREADABLE = "Can't read the images in this conversation";

const COPY_FAILED = "Could not copy the prompt";

const INITIAL_FILTERS: ModelFilterState = {
  ...DEFAULT_MODEL_FILTERS,
  recommendedOnly: false,
};

function sameSource(
  a: { nodeId: string; handle: string },
  b: { nodeId: string; handle: string }
): boolean {
  return a.nodeId === b.nodeId && a.handle === b.handle;
}

function withSetting(
  settings: Readonly<Record<string, string>>,
  key: string,
  value: string | undefined
): Record<string, string> {
  const next = { ...settings };
  if (value === undefined) {
    delete next[key];
  } else {
    next[key] = value;
  }
  return next;
}

function messageOf(error: unknown): string {
  return error instanceof Error && error.message !== ""
    ? error.message
    : "Could not send the message";
}

/** The conversation of one chat node, in the panel docked beside the canvas. */
export function ChatFlowPanel({
  nodeId,
  onClose,
  config,
}: FlowNodePanelProps & { config: ChatNodeConfig<string> }) {
  const reactFlow = useReactFlow();
  const history = useCanvasHistory();
  const writerStatus = useCanvasWriterStatus();
  const preparation = useFlowLeavePreparation();
  const writeNodeData = useStrictNodeDataWrite();
  const readOnly = writerStatus !== "owner";
  const nodeData = useNodesData(nodeId);
  const chat = readChatNodeData(nodeData?.data);
  const conversation = useChatConversation(nodeId, config);
  const sockets = useChatSockets(nodeId, config);
  const linked = useLinkedBlockIds(chat.promptLinks, config.textEditorKind);
  const prompts = usePromptOnCanvas(nodeId, config);
  const catalog = useStore($modelCatalog);
  const pickerModels = React.useMemo(
    () => chatModels(catalog.models),
    [catalog.models]
  );
  const model: ModelSummary | undefined = catalog.models.find(
    (candidate) =>
      candidate.id === chat.modelRef && candidate.outputModality === "text"
  );
  const operation = model ? chatOperation(model) : undefined;
  const modelIssue =
    modelAccessIssue(catalog, "text", chat.modelRef, operation?.operationId) ??
    (operation ? undefined : "Choose a model that supports conversations.");

  const {
    draft,
    setDraft,
    clearIf: clearDraftIf,
  } = useChatDraft(
    chat.draft,
    (text) => reactFlow.updateNodeData(nodeId, { draft: text }),
    preparation?.registerDraft,
    async (draft) => {
      await writeNodeData(nodeId, (data) => ({ ...data, draft }));
      if (reactFlow.getNode(nodeId)?.data.draft !== draft) {
        throw new Error("The current Chat draft is missing from the canvas.");
      }
    }
  );
  const [refusal, setRefusal] = React.useState<string | null>(null);
  const [confirm, setConfirm] = React.useState<ChatPanelProps["confirm"]>(null);
  React.useLayoutEffect(() => {
    if (confirm !== null) {
      return preparation?.registerDraft(async () => {
        throw new Error(
          "Confirm or cancel the pending Chat send before updating."
        );
      });
    }
  }, [confirm, preparation]);
  const [filters, setFilters] =
    React.useState<ModelFilterState>(INITIAL_FILTERS);
  const [sort, setSort] = React.useState<ModelSortKey>(DEFAULT_MODEL_SORT);
  const [pickerOpen, setPickerOpen] = React.useState(false);
  // Bumped each minute while the cache is warm, so its countdown moves.
  const [, setTick] = React.useState(0);

  const { ordered, streaming, failures } = conversation;
  const canvasId = useFlowCanvasId();
  const { shared, checking } = useSharedChatTurn(
    config.readSharedTurn,
    canvasId,
    nodeId,
    ordered
  );
  const remote = shared?.state === "running" && !streaming ? shared : null;
  const unreadable = conversation.status === "unreadable";
  const meter = chatMeter({
    ordered,
    contextLength: model?.contextLength ?? 0,
    now: Date.now(),
  });
  const cacheWarm = meter.cache?.kind === "warm";
  React.useEffect(() => {
    if (!cacheWarm) {
      return;
    }
    const timer = setInterval(() => setTick((tick) => tick + 1), MINUTE_MS);
    return () => clearInterval(timer);
  }, [cacheWarm]);

  const holdsImages = meter.images > 0;
  const planned = React.useMemo(
    () => planChatAttachments(sockets.wired, ordered),
    [ordered, sockets.wired]
  );
  const inputs = sockets.wired.map((input) => ({
    label: formatInputLabel(input.index, input.sourceLabel),
    willSend: planned.some(
      (attachment) =>
        attachment.kind !== "removed" &&
        sameSource(attachment.source, input.source)
    ),
  }));
  const messages = React.useMemo(
    () =>
      chatMessageViewModels(
        ordered,
        streaming,
        failures,
        linked,
        shared,
        checking
      ),
    [failures, linked, ordered, streaming, shared, checking]
  );

  const blocks = React.useMemo(() => collectPromptBlocks(ordered), [ordered]);

  // `navigator.clipboard` is undefined on an insecure origin, so the call
  // itself can throw before any promise exists.
  const onCopy = async (block: ChatBlockView) => {
    try {
      await navigator.clipboard.writeText(block.body);
    } catch (error) {
      console.error("flow: the prompt could not be copied", error);
      config.notify(COPY_FAILED);
    }
  };

  // Put and Update always take the block's latest revision.
  const onPutOnCanvas = (view: ChatBlockView) => {
    const block = blocks.find((candidate) => candidate.id === view.id);
    if (block === undefined) {
      return;
    }
    const linkedNode = prompts.linkedNode(block.id);
    (linkedNode === null
      ? prompts.put(block)
      : prompts.update(block, linkedNode)
    ).catch((error: unknown) => {
      console.error("flow: the prompt could not be put on the canvas", error);
      config.notify(messageOf(error));
    });
  };

  const contextWired = sockets.context !== null;
  const contextBinding = usePromptBinding(
    nodeId,
    "contextPrompt",
    !contextWired
  );

  const rowState = (candidate: ModelSummary): ModelRowState => {
    const unavailable = modelAccessIssue(
      catalog,
      "text",
      candidate.id,
      chatOperation(candidate)?.operationId
    );
    if (unavailable !== undefined) {
      return { disabled: true, reason: unavailable };
    }
    if (
      holdsImages &&
      chatOperation(candidate)?.inputs.messageImages === undefined
    ) {
      return { disabled: true, reason: IMAGES_UNREADABLE };
    }
    return { disabled: false };
  };

  const settingFields = operation
    ? Object.entries(operation.settings).flatMap(([key, domain]) => {
        const options = (domain.values ?? []).filter(
          (item): item is string => typeof item === "string"
        );
        if (domain.type !== "string" || options.length === 0) {
          return [];
        }
        return [
          <ChatSettingMenu
            disabled={readOnly}
            hint={SETTING_HINTS[key]}
            key={key}
            label={key === "effort" ? "Effort" : key}
            onChange={(next) =>
              history.record(
                "Change settings",
                () =>
                  reactFlow.updateNodeData(nodeId, {
                    settings: withSetting(chat.settings, key, next),
                  }),
                { scope: fieldScope(nodeId, ["settings"]) }
              )
            }
            options={orderSettingOptions(options).map((option) => ({
              value: option,
              label: option,
            }))}
            value={chat.settings[key]}
          />,
        ];
      })
    : [];

  const onSend = () => {
    const text = draft;
    setRefusal(null);
    const failed = (error: unknown) => {
      console.error("flow: the chat message could not be sent", error);
      config.notify(messageOf(error));
    };
    conversation.send(text).then((outcome) => {
      if (outcome.kind === "sent") {
        clearDraftIf(text);
      } else if (outcome.kind === "refused") {
        setRefusal(outcome.error);
      } else {
        setConfirm({
          text: `This message resends about ${formatChatTokens(outcome.tokens)} tokens without the cache.`,
          onConfirm: () => {
            setConfirm(null);
            outcome.send().then(
              () => clearDraftIf(text),
              (error) => setRefusal(messageOf(error))
            );
          },
          onCancel: () => setConfirm(null),
        });
      }
    }, failed);
  };

  const view = (
    <DockedPanel
      onClose={onClose}
      title={chat.name?.trim() ? chat.name : config.title}
    >
      <ChatPanel
        autoFocus
        canSend={
          !(modelIssue || unreadable) &&
          streaming === null &&
          remote === null &&
          confirm === null &&
          (draft.trim() !== "" || planned.length > 0)
        }
        confirm={confirm}
        context={
          <div className="flex flex-col gap-1.5">
            <span className={FIELD_LABEL_CLASS}>Context</span>
            <ExpandableTextarea
              autoGrow
              binding={contextBinding}
              className={cn("nowheel", contextWired && WIRED_TEXTAREA_CLASS)}
              label="Context"
              onValueChange={(next) => {
                history.record(
                  "Edit prompt",
                  () =>
                    reactFlow.updateNodeData(nodeId, { contextPrompt: next }),
                  {
                    scope: fieldScope(nodeId, ["contextPrompt"]),
                    coalesceKey: `${nodeId}:contextPrompt`,
                    flush: false,
                  }
                );
              }}
              placeholder="Optional: who the model is, what you are making"
              readOnly={contextWired || readOnly}
              value={
                contextWired ? (sockets.context ?? "") : chat.contextPrompt
              }
            />
          </div>
        }
        draft={draft}
        inputs={inputs}
        messages={messages}
        meter={formatChatMeter(meter)}
        modelAction={
          catalog.isLoading
            ? undefined
            : modelRecoveryAction(canOfferSamples(catalog.access, "text"))
        }
        modelIssue={modelIssue}
        modelPicker={
          <Popover onOpenChange={setPickerOpen} open={pickerOpen}>
            <PopoverTrigger asChild>
              <ChatModelTrigger
                aria-label="Model"
                className="w-40 justify-between"
                disabled={readOnly}
                name={model?.name ?? chat.modelRef}
                title={chat.modelRef}
              />
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="w-[min(420px,calc(100vw-1rem))] p-0"
              collisionPadding={8}
              side="top"
            >
              <ModelPicker
                allowedModalities={["text"]}
                availableHosts={catalog.hosts}
                filters={filters}
                isLoading={catalog.isLoading}
                isStale={catalog.isStale}
                models={pickerModels}
                onFiltersChange={setFilters}
                onSortChange={setSort}
                onValueChange={(value) => {
                  setRefusal(null);
                  setConfirm(null);
                  history.record(
                    "Change model",
                    () => reactFlow.updateNodeData(nodeId, { modelRef: value }),
                    { scope: fieldScope(nodeId, ["modelRef"]) }
                  );
                  setPickerOpen(false);
                }}
                rowState={rowState}
                sort={sort}
                value={chat.modelRef}
              />
            </PopoverContent>
          </Popover>
        }
        onCopy={onCopy}
        onDraftChange={setDraft}
        onPutOnCanvas={onPutOnCanvas}
        onRetry={(messageId) => {
          if (remote || modelIssue) {
            return;
          }
          const review =
            config.readSharedTurn?.(
              canvasId,
              nodeId,
              AbortSignal.timeout(10_000),
              messageId
            ) ?? Promise.resolve(null);
          review
            .then((turn) => {
              if (turn?.state === "running") {
                return;
              }
              if (
                turn?.messageId === messageId &&
                (turn.state === "complete" ||
                  turn.state === "delivered" ||
                  turn.state === "interrupted")
              ) {
                config.notify(
                  "Check History before sending a new message. The previous request may have completed."
                );
                return;
              }
              return conversation.retry(
                messageId,
                turn?.messageId === messageId ? turn.turnId : undefined
              );
            })
            .catch((error) => {
              console.error("flow: the chat retry failed", error);
              config.notify(messageOf(error));
            });
        }}
        onSend={onSend}
        onStop={conversation.stop}
        readOnly={readOnly}
        refusal={unreadable ? UNREADABLE_CONVERSATION : refusal}
        settings={settingFields.length > 0 ? settingFields : null}
        streaming={streaming !== null}
      />
    </DockedPanel>
  );
  // Its card was deleted: the curtain slides out showing what it showed,
  // not a conversation emptied under it.
  const lastView = React.useRef(view);
  if (nodeData !== null) {
    lastView.current = view;
  }
  return lastView.current;
}
