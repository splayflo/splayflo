import type * as React from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/Tooltip";

/**
 * Names an icon-only control on hover and on keyboard focus. The trigger is a
 * span around the control, not the control: a disabled button takes no
 * pointer events, so a trigger on it would never open. Needs a
 * `TooltipProvider` above it (each panel has one).
 */
export function HoverName({
  name,
  children,
}: {
  name: string;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex">{children}</span>
      </TooltipTrigger>
      <TooltipContent>{name}</TooltipContent>
    </Tooltip>
  );
}
