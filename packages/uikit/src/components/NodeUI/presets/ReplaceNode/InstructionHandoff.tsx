import { type ReactNode, useEffect, useRef, useState } from "react";
import { useMotionReduced } from "@/motion";
import { cn } from "@/utils/cn";

const OPACITY_PROPERTY = "opacity";

export function InstructionHandoff({
  children,
  open,
  switching,
}: {
  children: ReactNode;
  open: boolean;
  switching: boolean;
}) {
  const reduced = useMotionReduced();
  const [ready, setReady] = useState(open);
  const field = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = field.current;
    if (!open) {
      setReady(false);
      return;
    }
    if (!element) {
      return;
    }
    if (reduced || Number(getComputedStyle(element).opacity) >= 1) {
      setReady(true);
      return;
    }
    const allowInput = (event: TransitionEvent) => {
      if (event.target === element && event.propertyName === OPACITY_PROPERTY) {
        setReady(true);
      }
    };
    element.addEventListener("transitionstart", allowInput);
    return () => element.removeEventListener("transitionstart", allowInput);
  }, [open, reduced]);

  return (
    <div
      className={cn(
        "grid",
        open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        !reduced && "transition-[grid-template-rows]",
        !reduced &&
          (open && !switching
            ? "duration-(--motion-handoff-fade-in) ease-enter"
            : "delay-(--motion-handoff-transfer-delay) duration-(--motion-handoff-transfer) ease-exit")
      )}
      data-instructions
    >
      <div
        aria-hidden={!(open && (ready || reduced))}
        className={cn(
          "min-h-0",
          open ? "opacity-100" : "opacity-0",
          !reduced && "transition-opacity",
          !reduced &&
            (open
              ? "duration-(--motion-handoff-fade-in) ease-enter"
              : "duration-(--motion-handoff-fade-out) ease-exit"),
          !reduced &&
            open &&
            (switching
              ? "delay-(--motion-handoff-enter-delay)"
              : "delay-(--motion-handoff-fade-in)")
        )}
        inert={!(open && (ready || reduced))}
        ref={field}
      >
        <div className="pt-3" data-instruction-content>
          {children}
        </div>
      </div>
    </div>
  );
}
