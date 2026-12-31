import { AnimatePresence } from "motion/react";
import * as React from "react";
import { IconButton } from "@/components/Button/IconButton";
import { ExpandBlock } from "@/components/ExpandBlock";
import { Node } from "@/components/NodeUI/Node";
import { NODE_BODY_PAD_X_CLASS } from "@/components/NodeUI/Node/Node.tokens";
import { ArrowUp, Square } from "@/icons";
import { cn } from "@/utils/cn";
import { ChatMessageView } from "./ChatMessageView";
import type { ChatPanelProps } from "./ChatPanel.types";
import { CHAT_COMPOSER_MAX_ROWS } from "./constants";
import { useAutoRows } from "./useAutoRows/useAutoRows";
import { useStickToBottom } from "./useStickToBottom/useStickToBottom";

/**
 * The chat itself, for `DockedPanel`: the Context at the top, the
 * conversation, and the message box, which holds the inputs about to be sent,
 * the model, its settings and Send. It is controlled: the host owns every
 * message, the draft and what a send does.
 */
export function ChatPanel({
  modelPicker,
  settings,
  context,
  meter,
  inputs,
  messages,
  draft,
  onDraftChange,
  canSend,
  modelIssue,
  onRefreshModels,
  modelAction,
  streaming,
  onSend,
  onStop,
  onRetry,
  onCopy,
  onPutOnCanvas,
  confirm,
  refusal,
  readOnly,
  autoFocus = false,
}: ChatPanelProps) {
  const replyInProgress =
    streaming ||
    messages.some(
      (message) =>
        message.role === "assistant" &&
        (message.state === "streaming" || message.state === "pending")
    );
  const { ref, onScroll } = useStickToBottom<HTMLDivElement>(messages);
  const boxRef = React.useRef<HTMLTextAreaElement>(null);
  useAutoRows(boxRef, draft, { min: 2, max: CHAT_COMPOSER_MAX_ROWS });
  // Only on mount: the panel's host may still be sliding open, and a focus
  // that scrolled would shift it.
  const focusOnMount = React.useRef(autoFocus);
  React.useEffect(() => {
    if (focusOnMount.current) {
      boxRef.current?.focus({ preventScroll: true });
    }
  }, []);
  const sendable = canSend && !readOnly && !modelIssue;
  const recovery =
    modelAction ??
    (onRefreshModels
      ? { label: "Refresh models", onClick: onRefreshModels }
      : undefined);

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    ) {
      return;
    }
    event.preventDefault();
    if (sendable) {
      onSend();
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col" data-slot="chat-panel">
      <fieldset
        className={cn(
          "m-0 min-w-0 border-0 border-glass-inset-border border-b py-3",
          NODE_BODY_PAD_X_CLASS
        )}
        disabled={readOnly}
      >
        {context}
      </fieldset>
      <div
        className={cn(
          "nowheel min-h-0 flex-1 overflow-y-auto py-5",
          NODE_BODY_PAD_X_CLASS
        )}
        onScroll={onScroll}
        ref={ref}
      >
        <ol aria-live="polite" className="flex flex-col gap-6">
          {messages.map((message) => (
            <ChatMessageView
              key={message.id}
              message={message}
              modelIssue={modelIssue}
              onCopy={onCopy}
              onPutOnCanvas={onPutOnCanvas}
              onRetry={onRetry}
              readOnly={readOnly}
              streaming={replyInProgress}
            />
          ))}
        </ol>
      </div>
      <div className={cn("flex flex-col pb-3", NODE_BODY_PAD_X_CLASS)}>
        <AnimatePresence initial={false}>
          {confirm ? (
            <ExpandBlock className="pb-2" key="confirm">
              <Node.StatusPanel tone="warning">
                <span className="block">{confirm.text}</span>
                <span className="mt-2 flex gap-2">
                  <Node.Action
                    aria-description={modelIssue}
                    disabled={readOnly || Boolean(modelIssue)}
                    onClick={confirm.onConfirm}
                    shape="text"
                    tone="inherit"
                  >
                    Send anyway
                  </Node.Action>
                  <Node.Action
                    disabled={readOnly}
                    onClick={confirm.onCancel}
                    shape="text"
                    tone="inherit"
                  >
                    Cancel
                  </Node.Action>
                </span>
              </Node.StatusPanel>
            </ExpandBlock>
          ) : null}
        </AnimatePresence>
        <fieldset
          className="m-0 flex min-w-0 cursor-text flex-col rounded-box border border-input/80 bg-glass-inset-bg transition-colors focus-within:border-ring/80 disabled:cursor-default disabled:opacity-60"
          data-slot="chat-composer"
          disabled={readOnly}
          onPointerDown={(event) => {
            // A press on the box's padding or empty toolbar puts the caret in the text.
            if (event.target === event.currentTarget) {
              event.preventDefault();
              boxRef.current?.focus();
            }
          }}
        >
          {inputs.length > 0 ? (
            <ul
              aria-label="Inputs"
              className="flex flex-wrap gap-1 px-3 pt-2.5"
            >
              {inputs
                .map((input, position) => ({
                  input,
                  key: `${input.label}-${position}`,
                }))
                .map(({ input, key }) => (
                  <li
                    className={cn(
                      "flex h-6 min-w-0 max-w-full items-center gap-1.5 rounded-full border px-2 text-meta",
                      input.willSend
                        ? "border-glass-border-strong text-foreground"
                        : "border-glass-inset-border border-dashed text-muted-foreground"
                    )}
                    key={key}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "size-1.5 shrink-0 rounded-full",
                        input.willSend
                          ? "bg-node-complete-fill"
                          : "border border-muted-foreground/60"
                      )}
                    />
                    <span className="truncate">{input.label}</span>
                    <span className="sr-only">
                      {input.willSend ? "Will be sent" : "Will not be sent"}
                    </span>
                  </li>
                ))}
            </ul>
          ) : null}
          <textarea
            aria-label="Message"
            className="block w-full resize-none bg-transparent px-3 pt-2.5 pb-1 text-foreground text-sm leading-5 outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
            disabled={readOnly}
            onChange={(event) => onDraftChange(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Ask for a prompt, or say what to change"
            ref={boxRef}
            value={draft}
          />
          <div className="flex min-w-0 items-center gap-0.5 py-1.5 pr-1.5 pl-1">
            {modelPicker}
            {settings}
            <span className="min-w-2 flex-1" />
            {streaming ? (
              <IconButton
                className="rounded-full [&_svg]:size-3 [&_svg]:fill-current"
                disabled={readOnly}
                icon={Square}
                label="Stop"
                onClick={onStop}
                size="sm"
                variant="outline"
              />
            ) : (
              <IconButton
                aria-description={modelIssue}
                className="rounded-full [&_svg]:size-4"
                disabled={!sendable}
                icon={ArrowUp}
                label="Send"
                onClick={onSend}
                size="sm"
                variant="solid"
              />
            )}
          </div>
        </fieldset>
        {meter === null ? null : (
          <p
            className="truncate px-1 pt-2 text-meta text-muted-foreground tabular-nums"
            data-slot="chat-meter"
            title={meter}
          >
            {meter}
          </p>
        )}
        <AnimatePresence initial={false}>
          {modelIssue || refusal ? (
            <ExpandBlock className="pt-2" key="send-issue">
              <Node.StatusPanel
                role="alert"
                tone={modelIssue ? "warning" : "danger"}
              >
                {modelIssue ?? refusal}
                <AnimatePresence initial={false}>
                  {modelIssue && recovery ? (
                    <ExpandBlock className="pt-3" key="refresh">
                      <Node.Action
                        onClick={recovery.onClick}
                        shape="text"
                        tone="inherit"
                      >
                        {recovery.label}
                      </Node.Action>
                    </ExpandBlock>
                  ) : null}
                </AnimatePresence>
              </Node.StatusPanel>
            </ExpandBlock>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}
