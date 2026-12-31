import * as React from "react";
import { ChevronDown } from "@/icons";
import { cn } from "@/utils/cn";
import { Node } from "../../Node";

export type RefinerDraftStripProps = {
  draft: string;
};

export function RefinerDraftStrip({ draft }: RefinerDraftStripProps) {
  const [open, setOpen] = React.useState(true);

  return (
    <div
      className="rounded-[0.5rem] border border-glass-inset-border"
      data-slot="refiner-draft-strip"
    >
      <button
        className="nodrag flex w-full cursor-pointer items-center gap-1.5 px-2.5 py-1.5 text-left"
        onClick={() => setOpen((prev) => !prev)}
        type="button"
      >
        <Node.SectionTitle className="flex-1">Draft prompt</Node.SectionTitle>
        <ChevronDown
          className={cn(
            "size-3 shrink-0 text-muted-foreground transition-transform",
            !open && "-rotate-90"
          )}
        />
      </button>
      {open ? (
        <p className="wrap-break-word px-2.5 pb-2 font-mono text-meta text-muted-foreground leading-relaxed">
          {draft}
        </p>
      ) : null}
    </div>
  );
}
