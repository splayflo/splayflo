import * as React from "react";
import { cn } from "@/utils/cn";

const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.ComponentPropsWithoutRef<"textarea">
>(({ className, ...props }, ref) => (
  <textarea
    className={cn(
      "box-border block min-h-16 w-full rounded-field border border-input/80 bg-transparent px-3 py-2 font-mono text-base text-foreground transition-[border-color,box-shadow] md:text-sm",
      "placeholder:text-muted-foreground",
      "focus-visible:border-ring/80 focus-visible:outline-none",
      "disabled:cursor-not-allowed disabled:opacity-50",
      className
    )}
    data-slot="textarea"
    ref={ref}
    {...props}
  />
));

Textarea.displayName = "Textarea";

export { Textarea };
