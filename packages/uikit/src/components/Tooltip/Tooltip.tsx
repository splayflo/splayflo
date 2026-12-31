import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import type * as React from "react";
import { forwardRef } from "react";
import { cn } from "@/utils/cn";

function TooltipProvider({
  delayDuration = 200,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Provider>) {
  return (
    <TooltipPrimitive.Provider
      data-slot="tooltip-provider"
      delayDuration={delayDuration}
      {...props}
    />
  );
}

function Tooltip(props: React.ComponentProps<typeof TooltipPrimitive.Root>) {
  return <TooltipPrimitive.Root data-slot="tooltip" {...props} />;
}

function TooltipTrigger(
  props: React.ComponentProps<typeof TooltipPrimitive.Trigger>
) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />;
}

const TooltipContent = forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 6, ...props }, ref) => (
  <TooltipPrimitive.Portal>
    <TooltipPrimitive.Content
      className={cn(
        "z-50 rounded-md border border-glass-border-strong bg-glass-bg-heavy px-2 py-1 text-foreground text-xs",
        "shadow-[0_8px_32px_var(--glass-shadow)] backdrop-blur-[16px] backdrop-saturate-150",
        "data-[state=closed]:animate-overlay-close data-[state=delayed-open]:animate-overlay-open data-[state=instant-open]:animate-overlay-open",
        className
      )}
      data-slot="tooltip-content"
      ref={ref}
      sideOffset={sideOffset}
      {...props}
    />
  </TooltipPrimitive.Portal>
));
TooltipContent.displayName = TooltipPrimitive.Content.displayName;

export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger };
