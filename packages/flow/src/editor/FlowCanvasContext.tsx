import * as React from "react";

const FlowCanvasContext = React.createContext<string | null>(null);

export function FlowCanvasProvider({
  canvasId,
  children,
}: {
  canvasId: string;
  children: React.ReactNode;
}) {
  return (
    <FlowCanvasContext.Provider value={canvasId}>
      {children}
    </FlowCanvasContext.Provider>
  );
}

export function useFlowCanvasId(): string {
  const canvasId = React.useContext(FlowCanvasContext);
  if (!canvasId) {
    throw new Error("useFlowCanvasId must be used inside <FlowEditor>");
  }
  return canvasId;
}
