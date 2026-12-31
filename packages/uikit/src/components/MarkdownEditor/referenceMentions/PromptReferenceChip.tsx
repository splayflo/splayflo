import { type NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import { AnimatePresence } from "motion/react";
import * as React from "react";
import { ExpandBlock } from "@/components/ExpandBlock";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/Popover";
import { Image as ImageIcon, Unlink2, Video } from "@/icons";
import { cn } from "@/utils/cn";
import { isPromptReferenceMention } from "./isPromptReferenceMention";
import { PromptReferenceChoices } from "./PromptReferenceChoices";
import { PromptReferenceContext } from "./PromptReferenceContext";

const actionClass =
  "nodrag nopan w-full rounded-field px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent focus-visible:bg-accent disabled:cursor-not-allowed disabled:opacity-50";

export function PromptReferenceChip({
  node,
  editor,
  deleteNode,
  updateAttributes,
}: NodeViewProps) {
  const field = React.useContext(PromptReferenceContext);
  const controls = field?.controls;
  const [open, setOpen] = React.useState(false);
  const [replacing, setReplacing] = React.useState(false);
  const mention = node.attrs;
  if (!isPromptReferenceMention(mention)) {
    return <NodeViewWrapper as="span">Missing reference</NodeViewWrapper>;
  }
  const current = controls?.options.find(
    (option) =>
      option.edgeId === mention.edgeId &&
      option.kind === mention.kind &&
      option.sourceId === mention.sourceId &&
      option.sourceHandle === mention.sourceHandle
  );
  const missing = controls !== undefined && !current;
  const name =
    current?.name ?? controls?.missingName?.(mention) ?? mention.name;
  const Icon = missing ? Unlink2 : mention.kind === "image" ? ImageIcon : Video;
  const label = (
    <>
      <Icon aria-hidden className="size-3 shrink-0" />
      <span className="min-w-0 truncate">@{name}</span>
      {missing ? <span className="shrink-0">· missing</span> : null}
    </>
  );
  const chipClass = cn(
    "nodrag nopan inline-flex max-w-full items-baseline gap-1 rounded-field border px-1 align-baseline font-medium text-xs/5 transition-colors [&_svg]:self-center",
    missing
      ? "border-badge-danger-border border-dashed bg-badge-danger-bg text-badge-danger-text"
      : "border-badge-info-border bg-badge-info-bg text-badge-info-text"
  );
  return (
    <NodeViewWrapper
      as="span"
      contentEditable={false}
      data-reference-edge={mention.edgeId}
    >
      {controls && !field?.readOnly ? (
        <Popover
          onOpenChange={(next) => {
            setOpen(next);
            if (next) {
              setReplacing(false);
            }
          }}
          open={open}
        >
          <PopoverTrigger asChild>
            <button
              aria-label={`${name}, ${missing ? "missing" : "connected"} reference`}
              className={chipClass}
              onMouseDown={(event) => event.preventDefault()}
              type="button"
            >
              {label}
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            aria-label={`${name} reference`}
            className="nodrag nopan nowheel w-64 p-2"
            collisionPadding={8}
            data-inline-expand-focus-portal=""
            onCloseAutoFocus={(event) => event.preventDefault()}
            onEscapeKeyDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
              editor.view.focus();
            }}
          >
            <p className="mb-1.5 px-2 text-meta text-muted-foreground">
              {replacing
                ? "Choose replacement"
                : `${name} · ${missing ? "Missing reference" : `Reference ${mention.kind}`}`}
            </p>
            {replacing ? (
              <PromptReferenceChoices
                active={open}
                onDismiss={() => setReplacing(false)}
                onPick={(option) => {
                  updateAttributes(option);
                  setOpen(false);
                  editor.commands.focus();
                }}
                options={controls.options}
              />
            ) : (
              <div className="flex flex-col">
                <AnimatePresence initial={false}>
                  {missing &&
                  controls.onReconnect &&
                  (controls.canReconnect?.(mention) ?? true) ? (
                    <ExpandBlock key="reconnect">
                      <div className="pb-1">
                        <button
                          className={actionClass}
                          onClick={() => {
                            controls.onReconnect?.(mention);
                            setOpen(false);
                            editor.view.focus();
                          }}
                          type="button"
                        >
                          Reconnect {name} wire
                        </button>
                      </div>
                    </ExpandBlock>
                  ) : null}
                </AnimatePresence>
                <button
                  className={actionClass}
                  disabled={!controls.options.length}
                  onClick={() => setReplacing(true)}
                  type="button"
                >
                  Choose replacement
                </button>
                <button
                  className={cn(actionClass, "mt-1")}
                  onClick={() => {
                    setOpen(false);
                    deleteNode();
                    editor.commands.focus();
                  }}
                  type="button"
                >
                  Remove mention
                </button>
              </div>
            )}
          </PopoverContent>
        </Popover>
      ) : (
        <span className={chipClass}>{label}</span>
      )}
    </NodeViewWrapper>
  );
}
