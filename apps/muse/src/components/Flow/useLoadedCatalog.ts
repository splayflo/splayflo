import { useStore } from "@nanostores/react";
import { useModelCatalog } from "@splayflo/flow";
import type { HostId, ModelSummary } from "@splayflo/models";
import { $llmMock } from "@splayflo/uikit";
import * as React from "react";
import { museSession } from "@/session/museSession";
import { API_BASE } from "./apiBase";

/** The model catalog `prepareCanvasForAdoption` classifies a canvas by. */
export type LoadedCatalog = {
  models: readonly ModelSummary[];
  defaultHost: HostId | undefined;
};

/**
 * The model catalog a canvas is prepared with outside an editor (sync spec
 * §7: its caller waits for the catalog first, as `FlowEditor` opens a canvas
 * only once it has loaded): one promise per mount, resolved with the catalog
 * the first time `useModelCatalog` has stopped loading. The move of this
 * browser's canvases and Import canvas wait on it.
 */
export function useLoadedCatalog(): () => Promise<LoadedCatalog> {
  const { models, defaultHost, isLoading } = useModelCatalog({
    baseUrl: API_BASE,
    personId: useStore(museSession.$tabPerson)?.id,
    mock: useStore($llmMock),
    publish: false,
  });
  const [loaded] = React.useState(() => {
    let resolve: (catalog: LoadedCatalog) => void = () => undefined;
    const promise = new Promise<LoadedCatalog>((done) => {
      resolve = done;
    });
    return {
      promise,
      resolve: (catalog: LoadedCatalog) => resolve(catalog),
    };
  });
  React.useEffect(() => {
    if (!isLoading) {
      loaded.resolve({ models, defaultHost });
    }
  }, [isLoading, models, defaultHost, loaded]);
  return React.useCallback(() => loaded.promise, [loaded]);
}
