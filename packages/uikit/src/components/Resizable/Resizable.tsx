import * as React from "react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { cn } from "@/utils/cn";

const ResizableContext = React.createContext<{
  orientation: "horizontal" | "vertical";
}>({
  orientation: "horizontal",
});

function ResizablePanelGroup({
  className,
  orientation = "horizontal",
  ...props
}: React.ComponentProps<typeof Group> & {
  orientation?: "horizontal" | "vertical";
}) {
  return (
    <ResizableContext.Provider value={{ orientation }}>
      <Group
        className={cn(
          "flex h-full w-full",
          orientation === "vertical" ? "flex-col" : "flex-row",
          className
        )}
        data-slot="resizable-panel-group"
        orientation={orientation}
        {...props}
      />
    </ResizableContext.Provider>
  );
}

function ResizablePanel(props: React.ComponentProps<typeof Panel>) {
  return <Panel data-slot="resizable-panel" {...props} />;
}

function ResizableHandle({
  className,
  withHandle,
  ...props
}: React.ComponentProps<typeof Separator> & {
  withHandle?: boolean;
}) {
  const { orientation } = React.useContext(ResizableContext);
  const isVertical = orientation === "vertical";

  return (
    <Separator
      className={cn(
        "relative flex items-center justify-center bg-border opacity-50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
        isVertical
          ? "h-px w-full shrink-0 cursor-row-resize"
          : "h-full w-px shrink-0 cursor-col-resize",
        className
      )}
      data-slot="resizable-handle"
      {...props}
    >
      {withHandle ? (
        <div
          className={cn(
            "pointer-events-none rounded-full bg-muted-foreground/60",
            isVertical ? "h-[3px] w-5" : "h-5 w-[3px]"
          )}
        />
      ) : null}
    </Separator>
  );
}

export { ResizableHandle, ResizablePanel, ResizablePanelGroup };
