import * as React from "react";
import type { FlowRegistry } from "./types";

const FlowRegistryContext = React.createContext<FlowRegistry<
  Record<string, unknown>
> | null>(null);

export function FlowRegistryProvider({
  registry,
  children,
}: {
  registry: FlowRegistry<Record<string, unknown>>;
  children: React.ReactNode;
}) {
  return (
    <FlowRegistryContext.Provider value={registry}>
      {children}
    </FlowRegistryContext.Provider>
  );
}

export function useFlowRegistry(): FlowRegistry<Record<string, unknown>> {
  const registry = React.useContext(FlowRegistryContext);
  if (!registry) {
    throw new Error("useFlowRegistry must be used inside <FlowEditor>");
  }
  return registry;
}
