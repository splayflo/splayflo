import {
  approvedFallbackModels,
  type HostId,
  type LlmModality,
  type ModelSummary,
} from "@splayflo/models";
import type { MuseAction } from "@splayflo/models/contracts/routing/supportsMuseAction";
import { atom } from "nanostores";

export type MuseActionStatus = Record<
  MuseAction,
  "off" | "invalid" | "configured"
>;

export type ProviderMode = "mock-only" | "unconfigured" | "configured";

export type ModelCatalogState = {
  /** Discovery can be stale while access is current. Bundled rows never authorize a Muse run. */
  access?: {
    owner: boolean;
    /** A live run was requested, but this server has no live provider enabled. */
    liveUnavailable?: boolean;
    live: readonly LlmModality[];
    /** Server choices for new cards only. Saved cards always keep their model. */
    initialModels?: Partial<Record<LlmModality | "chat", string>>;
    status: Partial<MuseActionStatus>;
  };
  models: readonly ModelSummary[];
  isLoading: boolean;
  isStale: boolean;
  defaultHost?: HostId;
  hosts: readonly HostId[];
};

/** Checked-in rows of the approved records: what shows until a catalog answers. */
export const OFFLINE_MODELS: readonly ModelSummary[] = approvedFallbackModels();

/**
 * The live model catalog, published by `useModelCatalog`.
 *
 * Registries read this store at call time instead of closing over a models
 * array. Closing over it made the registry — and therefore React Flow's
 * `nodeTypes` object — a new identity every time one of the per-modality
 * catalog queries settled, which remounted every node on the canvas.
 */
export const $modelCatalog = atom<ModelCatalogState>({
  models: OFFLINE_MODELS,
  isLoading: false,
  isStale: true,
  hosts: [],
});

export function publishModelCatalog(next: ModelCatalogState): void {
  const current = $modelCatalog.get();
  if (
    current.models === next.models &&
    current.access === next.access &&
    current.isLoading === next.isLoading &&
    current.isStale === next.isStale &&
    current.defaultHost === next.defaultHost &&
    current.hosts.join(",") === next.hosts.join(",")
  ) {
    return;
  }
  $modelCatalog.set(next);
}

/** Current catalog models — call inside a resolver, never capture the result. */
export function modelCatalogModels(): readonly ModelSummary[] {
  return $modelCatalog.get().models;
}

export function modelCatalogDefaultHost(): HostId | undefined {
  return $modelCatalog.get().defaultHost;
}

export function resetModelCatalog(): void {
  $modelCatalog.set({
    models: OFFLINE_MODELS,
    isLoading: false,
    isStale: true,
    hosts: [],
  });
}

/** A rejected contract needs a fresh catalog before the next Run. */
export const $modelCatalogRefresh = atom(0);

export function refreshModelCatalog() {
  $modelCatalogRefresh.set($modelCatalogRefresh.get() + 1);
}
