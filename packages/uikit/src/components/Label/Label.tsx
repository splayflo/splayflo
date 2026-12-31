import * as LabelPrimitive from "@radix-ui/react-label";
import * as React from "react";
import { cn } from "@/utils/cn";

const Label = React.forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root>
>(({ className, ...props }, ref) => (
  <LabelPrimitive.Root
    className={cn(
      "flex select-none items-center gap-2 font-medium text-sm leading-none",
      "peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
      className
    )}
    data-slot="label"
    ref={ref}
    {...props}
  />
));

Label.displayName = "Label";

export { Label };
