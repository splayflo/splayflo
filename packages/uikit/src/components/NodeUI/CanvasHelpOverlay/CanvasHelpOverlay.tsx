import * as React from "react";
import { cn } from "@/utils/cn";
import type { CanvasHelpOverlayProps } from "./CanvasHelpOverlay.types";

const KBD =
  "rounded-[5px] border border-glass-border bg-glass-inset-bg px-[7px] py-[2px] font-mono text-[0.625rem] text-muted-foreground";

export function CanvasHelpOverlay({
  open,
  title,
  sections,
  onClose,
}: CanvasHelpOverlayProps) {
  const dialogRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !dialogRef.current?.contains(event.target)
      ) {
        onClose();
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-[12] grid place-items-center bg-black/40"
      data-testid="help-backdrop"
      role="presentation"
    >
      <div
        aria-label={title}
        aria-modal="true"
        className="min-w-[320px] rounded-[14px] border border-glass-border bg-glass-bg p-[14px] shadow-glass backdrop-blur-[12px]"
        ref={dialogRef}
        role="dialog"
      >
        <div className="px-[4px] pb-[8px] text-muted-foreground text-section uppercase">
          {title}
        </div>
        {sections.map((section, index) => (
          <section
            className={cn(index > 0 && "mt-[10px]")}
            key={section.title ?? index}
          >
            {section.title ? (
              <div className="px-[4px] pb-[4px] text-muted-foreground text-xs">
                {section.title}
              </div>
            ) : null}
            {section.entries.map((entry) => (
              <div
                className="flex items-center gap-[10px] px-[4px] py-[6px]"
                key={entry.keys}
              >
                <kbd className={KBD}>{entry.keys}</kbd>
                <span className="text-foreground text-xs">
                  {entry.description}
                </span>
              </div>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
