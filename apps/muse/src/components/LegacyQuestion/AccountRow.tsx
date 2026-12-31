import * as React from "react";
import { cn } from "@/utils/cn";
import { ACCOUNT_TEXT_STEPS } from "./constants";

/**
 * The signed-in person's account on a row of its own, above the Move button:
 * the address's initial in a circle, then the address whole on one line. A
 * long address takes the first of `ACCOUNT_TEXT_STEPS` at which it fits and
 * is never broken; one that does not fit even at the smallest scrolls inside
 * its line.
 */
export function AccountRow({ email }: { email: string }) {
  const row = React.useRef<HTMLDivElement>(null);
  const line = React.useRef<HTMLSpanElement>(null);
  const [step, setStep] = React.useState(0);

  // One step smaller while the address overflows its line, before paint.
  React.useLayoutEffect(() => {
    const element = line.current;
    if (
      element !== null &&
      element.scrollWidth > element.clientWidth &&
      step < ACCOUNT_TEXT_STEPS.length - 1
    ) {
      setStep(step + 1);
    }
  }, [step]);

  // From the largest again when the row's width or the font changes: the
  // address may fit at a larger size now. The row is watched, not the line,
  // whose own width follows the size chosen.
  React.useEffect(() => {
    const element = row.current;
    if (element === null) {
      return;
    }
    let live = true;
    const restart = () => {
      if (live) {
        setStep(0);
      }
    };
    document.fonts?.ready.then(restart, () => undefined);
    if (typeof ResizeObserver === "undefined") {
      return () => {
        live = false;
      };
    }
    const observer = new ResizeObserver(restart);
    observer.observe(element);
    return () => {
      live = false;
      observer.disconnect();
    };
  }, []);

  return (
    <div
      className="flex items-center gap-3 rounded-field border border-border px-3 py-2"
      data-slot="account-row"
      ref={row}
    >
      <span
        aria-hidden="true"
        className="grid size-7 shrink-0 place-items-center rounded-full bg-primary font-medium text-primary-foreground text-xs"
      >
        {email.slice(0, 1).toUpperCase()}
      </span>
      <span
        className={cn(
          "min-w-0 overflow-x-auto whitespace-nowrap font-body text-foreground leading-tight",
          ACCOUNT_TEXT_STEPS[step]
        )}
        ref={line}
      >
        {email}
      </span>
    </div>
  );
}
