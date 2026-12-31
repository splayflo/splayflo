import * as React from "react";
import { cn } from "@/utils/cn";

const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type, ...props }, ref) => (
  <input
    className={cn(
      "box-border block h-10 w-full rounded-field border border-input/80 bg-transparent px-3 font-mono text-foreground text-sm transition-[border-color,box-shadow]",
      "placeholder:text-muted-foreground",
      "focus-visible:border-ring/80 focus-visible:outline-none",
      "disabled:cursor-not-allowed disabled:opacity-50",
      "file:border-0 file:bg-transparent file:font-medium file:text-sm",
      className
    )}
    data-slot="input"
    ref={ref}
    type={type}
    {...props}
  />
));

Input.displayName = "Input";

export { Input };
