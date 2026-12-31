import { AnimatePresence } from "motion/react";
import { ExpandBlock } from "@/components/ExpandBlock";
import { Node } from "@/components/NodeUI/Node";
import { MarkdownRenderer } from "@/components/NodeUI/presets/ViewerNode";
import { ChevronRight, RotateCw } from "@/icons";
import type { ChatMessageViewModel, ChatPanelProps } from "./ChatPanel.types";
import { ChatPromptBlockView } from "./ChatPromptBlockView";

type ChatMessageViewProps = Pick<
  ChatPanelProps,
  | "modelIssue"
  | "onCopy"
  | "onPutOnCanvas"
  | "onRetry"
  | "readOnly"
  | "streaming"
> & { message: ChatMessageViewModel };

/**
 * A reply reads as a document, not a node card: a 24px line and 12px between
 * blocks, so a paragraph, a list and a heading each sit apart.
 */
const CHAT_PROSE_CLASS =
  "space-y-3 leading-6 [&_h1]:mt-5 [&_h2]:mt-5 [&_h3]:mt-4 [&_li+li]:mt-1 [&_li>p]:mt-1 [&_ol]:pl-1 [&_ul]:pl-1";

/** A message from the user or a reply from the model. */
export function ChatMessageView({
  message,
  modelIssue,
  readOnly,
  streaming,
  onRetry,
  onCopy,
  onPutOnCanvas,
}: ChatMessageViewProps) {
  if (message.role === "user") {
    return (
      <li
        className="ml-auto flex max-w-[85%] flex-col items-end"
        data-slot="chat-message"
      >
        <p className="wrap-anywhere whitespace-pre-wrap rounded-box rounded-br-sm bg-glass-inset-bg px-3.5 py-2 text-sm leading-6">
          {message.text}
        </p>
        {message.chips.length > 0 ? (
          <ul className="flex flex-wrap justify-end gap-1 pt-1.5">
            {message.chips
              .map((chip, position) => ({ chip, key: `${chip}-${position}` }))
              .map(({ chip, key }) => (
                <li
                  className="max-w-full truncate rounded-full border border-glass-inset-border px-2 text-meta text-muted-foreground leading-5"
                  key={key}
                >
                  {chip}
                </li>
              ))}
          </ul>
        ) : null}
        <AnimatePresence initial={false}>
          {message.state === "unconfirmed" ? (
            <ExpandBlock className="pt-1.5" key="unconfirmed">
              <p className="text-meta text-muted-foreground">
                Reply delivery is unconfirmed. Check History before sending a
                new message.
              </p>
            </ExpandBlock>
          ) : null}
          {message.state === "no-reply" ? (
            <ExpandBlock className="pt-1.5" key="no-reply">
              <div className="flex flex-wrap items-center justify-end gap-x-1.5 gap-y-1 text-meta text-muted-foreground">
                <span>No reply</span>
                {message.error ? (
                  <>
                    <span aria-hidden>·</span>
                    <span>{message.error}</span>
                  </>
                ) : null}
                <Node.Action
                  aria-description={modelIssue}
                  disabled={readOnly || streaming || Boolean(modelIssue)}
                  onClick={() => onRetry(message.id)}
                  shape="text"
                >
                  <RotateCw aria-hidden />
                  Retry
                </Node.Action>
              </div>
            </ExpandBlock>
          ) : null}
        </AnimatePresence>
      </li>
    );
  }

  const live = message.state === "streaming";
  const segments = message.segments.map((segment, position) => ({
    segment,
    key: `${segment.kind}-${position}`,
    last: position === message.segments.length - 1,
  }));

  return (
    <li
      className="flex flex-col gap-4 text-foreground"
      data-slot="chat-message"
    >
      {message.reasoning && message.reasoning.trim() !== "" ? (
        <details className="group">
          <summary className="flex w-fit list-none items-center gap-1 font-medium text-muted-foreground text-xs hover:text-foreground [&::-webkit-details-marker]:hidden">
            <ChevronRight
              aria-hidden
              className="size-3.5 transition-transform group-open:rotate-90"
            />
            Thinking
          </summary>
          <p className="mt-2 ml-1.5 whitespace-pre-wrap border-glass-inset-border border-l-2 pl-3 text-muted-foreground text-xs italic leading-5">
            {message.reasoning.trim()}
          </p>
        </details>
      ) : null}
      {segments.map(({ segment, key, last }) =>
        segment.kind === "text" ? (
          <div className="min-w-0" key={key}>
            <MarkdownRenderer
              isStreaming={live && last}
              proseClassName={CHAT_PROSE_CLASS}
              value={segment.text}
            />
          </div>
        ) : (
          <ChatPromptBlockView
            block={segment.block}
            key={key}
            onCopy={onCopy}
            onPutOnCanvas={onPutOnCanvas}
            readOnly={readOnly}
          />
        )
      )}
      {message.state === "pending" ? (
        <output className="text-meta text-muted-foreground">
          Reply in progress
        </output>
      ) : null}
      {message.state === "stopped" ? (
        <span className="text-meta text-muted-foreground">Stopped</span>
      ) : null}
    </li>
  );
}
