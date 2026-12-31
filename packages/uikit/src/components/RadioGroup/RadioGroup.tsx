import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import type * as React from "react";
import { forwardRef } from "react";
import { Circle } from "@/icons";
import { cn } from "@/utils/cn";

const RadioGroup = forwardRef<
  React.ElementRef<typeof RadioGroupPrimitive.Root>,
  React.ComponentProps<typeof RadioGroupPrimitive.Root>
>(({ className, ...props }, ref) => (
  <RadioGroupPrimitive.Root
    className={cn("grid gap-2", className)}
    data-slot="radio-group"
    ref={ref}
    {...props}
  />
));
RadioGroup.displayName = "RadioGroup";

const RadioGroupItem = forwardRef<
  React.ElementRef<typeof RadioGroupPrimitive.Item>,
  React.ComponentProps<typeof RadioGroupPrimitive.Item>
>(({ className, ...props }, ref) => (
  <RadioGroupPrimitive.Item
    className={cn(
      "inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-input text-primary outline-none",
      "cursor-pointer transition-colors",
      "focus-visible:border-ring focus-visible:outline-[3px] focus-visible:outline-ring focus-visible:outline-offset-0",
      "disabled:cursor-not-allowed disabled:opacity-50",
      "data-[state=checked]:border-primary",
      className
    )}
    data-slot="radio-group-item"
    ref={ref}
    {...props}
  >
    <RadioGroupPrimitive.Indicator
      className="flex items-center justify-center"
      data-slot="radio-group-indicator"
    >
      <Circle className="size-2 fill-current" />
    </RadioGroupPrimitive.Indicator>
  </RadioGroupPrimitive.Item>
));
RadioGroupItem.displayName = "RadioGroupItem";

export { RadioGroup, RadioGroupItem };
