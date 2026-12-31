import { AnimatePresence } from "motion/react";
import { type ReactNode, useState } from "react";
import { ExpandBlock } from "@/components/ExpandBlock";
import { ChevronDown } from "@/icons";
import { cn } from "@/utils/cn";

/** A card section closed at first, opening and closing on the `expand` pattern. */
export function DepthLightSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section
      aria-label={title}
      className="nodrag nokey nopan flex flex-col"
      data-slot="depth-light-section"
    >
      <button
        aria-expanded={open}
        className="flex items-center justify-between gap-2 py-1 text-left text-meta text-muted-foreground"
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        {title}
        <ChevronDown
          aria-hidden
          className={cn(
            "size-3.5 shrink-0 transition-transform",
            open && "rotate-180"
          )}
        />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <ExpandBlock className="flex flex-col gap-3 pt-2" key="body">
            {children}
          </ExpandBlock>
        )}
      </AnimatePresence>
    </section>
  );
}
