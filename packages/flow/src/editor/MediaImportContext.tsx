import * as React from "react";
import type { ImportMedia } from "@/editor/components/FlowEditor/useMediaImport/useMediaImport";

const MediaImportContext = React.createContext<ImportMedia | null>(null);

export function MediaImportProvider({
  importMedia,
  children,
}: {
  importMedia: ImportMedia;
  children: React.ReactNode;
}) {
  return (
    <MediaImportContext.Provider value={importMedia}>
      {children}
    </MediaImportContext.Provider>
  );
}

/**
 * Null outside a FlowEditor that wired media import — a registry with no
 * `mediaImportKind` is a legitimate configuration, so a node must be able to
 * ask and get "no".
 */
export function useImportMedia(): ImportMedia | null {
  return React.useContext(MediaImportContext);
}
