import * as React from "react";

/** Visitor interaction is independent of the canvas's storage ownership. */
export const FlowInteractionContext = React.createContext<
  "edit" | "presentation" | "sandbox"
>("edit");

export function usePresentationMode(): boolean {
  return React.useContext(FlowInteractionContext) === "presentation";
}

export function useSandboxMode(): boolean {
  return React.useContext(FlowInteractionContext) === "sandbox";
}
