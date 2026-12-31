import { Node } from "@/components/NodeUI/Node/Node";
import type { NodeActionProps } from "@/components/NodeUI/Node/NodeAction";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/Tooltip";

export function ReplaceAction({
  label,
  children,
  ...props
}: NodeActionProps & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Node.Action aria-label={label} {...props}>
          {children}
        </Node.Action>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
