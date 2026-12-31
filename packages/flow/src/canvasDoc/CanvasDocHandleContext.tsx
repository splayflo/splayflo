import * as React from "react";
import type { CanvasDocHandle } from "./types";

const CanvasDocHandleContext = React.createContext<CanvasDocHandle | null>(
  null
);

export function CanvasDocHandleProvider({
  handle,
  children,
}: {
  handle: CanvasDocHandle;
  children: React.ReactNode;
}) {
  return (
    <CanvasDocHandleContext.Provider value={handle}>
      {children}
    </CanvasDocHandleContext.Provider>
  );
}

export function useCanvasDocHandle(): CanvasDocHandle | null {
  return React.useContext(CanvasDocHandleContext);
}
