import type * as React from "react";
import { Button } from "@/components/Button";
import { cn } from "@/utils/cn";

const PILL_CLASS =
  "w-max max-w-full select-none text-balance rounded-full border border-[var(--chip-border)] bg-[var(--chip)] px-[12px] py-[6px] text-center text-meta text-muted-foreground shadow-glass backdrop-blur-[10px]";

type CanvasNoticeProps = {
  children: React.ReactNode;
  /**
   * The one way out a line offers, as a text button after it (sync's "Use
   * this server"). Most lines offer none.
   */
  action?: {
    label: string;
    onClick: () => void;
    /** A dialog can return focus to the current button after a remount. */
    dialogTriggerRef?: React.RefObject<HTMLButtonElement | null>;
  };
};

/**
 * One line of canvas status, as a pill in the canvas chrome tint. It says,
 * and offers at most one action; it never asks a question and has no
 * dismiss. `CanvasNotices` places it.
 */
export function CanvasNotice({ children, action }: CanvasNoticeProps) {
  if (action === undefined) {
    return <output className={PILL_CLASS}>{children}</output>;
  }
  return (
    <div
      className={cn(
        PILL_CLASS,
        "flex items-center gap-3 p-1 pl-4 text-xs max-sm:flex-col max-sm:gap-1.5 max-sm:rounded-2xl max-sm:p-2"
      )}
    >
      <output>{children}</output>
      <Button
        aria-haspopup={action.dialogTriggerRef ? "dialog" : undefined}
        className="shrink-0 rounded-full"
        onClick={action.onClick}
        ref={action.dialogTriggerRef}
        size="xs"
        type="button"
        variant="outline"
      >
        {action.label}
      </Button>
    </div>
  );
}
