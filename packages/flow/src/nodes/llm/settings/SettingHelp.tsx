import {
  Button,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@splayflo/uikit";
import { CircleHelp } from "@splayflo/uikit/icons";
import { type ReactNode, useRef, useState } from "react";

export function SettingHelp({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const touch = useRef(false);
  return (
    <TooltipProvider>
      <Tooltip onOpenChange={setOpen} open={open}>
        <TooltipTrigger asChild>
          <Button
            aria-expanded={open}
            aria-label={`About ${label.toLowerCase()}`}
            className="h-6 w-6 shrink-0 p-0 text-muted-foreground"
            onClick={(event) => {
              event.preventDefault();
              if (touch.current) {
                setOpen((value) => !value);
              }
            }}
            onPointerDown={(event) => {
              touch.current = event.pointerType === "touch";
              if (touch.current) {
                event.preventDefault();
              }
            }}
            ref={trigger}
            size="xs"
            variant="ghost"
          >
            <CircleHelp aria-hidden className="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent
          align="start"
          className="w-64 max-w-[calc(100vw-1rem)] space-y-2 p-3 leading-relaxed"
          collisionPadding={8}
          onEscapeKeyDown={(event) => event.stopPropagation()}
          onPointerDownOutside={(event) => {
            const target = event.detail.originalEvent.target;
            if (target instanceof Node && trigger.current?.contains(target)) {
              event.preventDefault();
            }
          }}
          side="top"
        >
          {children}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
