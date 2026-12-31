import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import type * as React from "react";
import { forwardRef } from "react";
import { Check } from "@/icons";
import { cn } from "@/utils/cn";

const Checkbox = forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  React.ComponentProps<typeof CheckboxPrimitive.Root>
>(({ className, ...props }, ref) => (
  <CheckboxPrimitive.Root
    className={cn(
      "inline-flex size-4 shrink-0 items-center justify-center rounded-[0.25rem] border border-input outline-none",
      "cursor-pointer transition-colors",
      "focus-visible:border-ring focus-visible:outline-[3px] focus-visible:outline-ring focus-visible:outline-offset-0",
      "disabled:cursor-not-allowed disabled:opacity-50",
      "data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground",
      className
    )}
    data-slot="checkbox"
    ref={ref}
    {...props}
  >
    <CheckboxPrimitive.Indicator
      className="flex items-center justify-center"
      data-slot="checkbox-indicator"
    >
      <Check className="size-3" />
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
));

Checkbox.displayName = "Checkbox";

export { Checkbox };
