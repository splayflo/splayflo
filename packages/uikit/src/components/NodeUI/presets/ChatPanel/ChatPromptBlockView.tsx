import { Node } from "@/components/NodeUI/Node";
import { Copy, LayoutGrid, RefreshCw } from "@/icons";
import type { ChatBlockView } from "./ChatPanel.types";

type ChatPromptBlockViewProps = {
  block: ChatBlockView;
  /** Every button is off: another tab holds the canvas. */
  readOnly: boolean;
  onCopy(block: ChatBlockView): void;
  onPutOnCanvas(block: ChatBlockView): void;
};

/**
 * One prompt block of a reply: its name, its text and the two things to do
 * with it, on a toolbar of their own under a rule, apart from the text.
 */
export function ChatPromptBlockView({
  block,
  readOnly,
  onCopy,
  onPutOnCanvas,
}: ChatPromptBlockViewProps) {
  const off = readOnly || !block.complete;

  return (
    <section
      className="flex flex-col rounded-box border border-glass-inset-border bg-glass-inset-bg"
      data-slot="chat-prompt-block"
    >
      <header className="flex items-center gap-2 px-3 pt-2.5">
        <h3 className="min-w-0 flex-1 truncate font-medium text-sm">
          {block.name}
        </h3>
        {block.complete ? null : (
          <span className="shrink-0 text-meta text-muted-foreground">
            In progress…
          </span>
        )}
        {block.revision === null ? null : (
          <span className="shrink-0 rounded-full border border-glass-inset-border px-1.5 font-mono text-meta text-muted-foreground tabular-nums leading-4">
            {`v${block.revision}`}
          </span>
        )}
      </header>
      <p className="nowheel wrap-anywhere max-h-56 overflow-y-auto whitespace-pre-wrap px-3 pt-1.5 pb-3 text-foreground/90 text-xs leading-5">
        {block.body}
      </p>
      <div className="flex gap-1 border-glass-inset-border border-t px-1.5 py-1.5">
        <Node.Action
          className="border-transparent"
          disabled={off}
          onClick={() => onCopy(block)}
          shape="text"
        >
          <Copy aria-hidden />
          Copy
        </Node.Action>
        <Node.Action
          className="border-transparent"
          disabled={off}
          onClick={() => onPutOnCanvas(block)}
          shape="text"
        >
          {block.onCanvas ? (
            <RefreshCw aria-hidden />
          ) : (
            <LayoutGrid aria-hidden />
          )}
          {block.onCanvas ? "Update" : "Put on canvas"}
        </Node.Action>
      </div>
    </section>
  );
}
