import { useStore } from "@nanostores/react";
import {
  type HostId,
  type LlmModality,
  type ModelSummary,
  mergeModelViews,
} from "@splayflo/models";
import { useQueries } from "@tanstack/react-query";
import * as React from "react";
import {
  $modelCatalogRefresh,
  OFFLINE_MODELS,
  type ProviderMode,
  publishModelCatalog,
} from "@/stores/modelCatalog";
import {
  type FetchCatalogModelsResult,
  fetchCatalogModels,
} from "./fetchCatalogModels";

const ONE_HOUR_MS = 60 * 60 * 1000;
const DEFAULT_MODALITIES: readonly LlmModality[] = [
  "text",
  "image",
  "video",
  "model",
  "audio",
];

export type ModelCatalogStatus = {
  isLoading?: boolean;
  isStale?: boolean;
};

export type UseModelCatalogResult = ModelCatalogStatus & {
  providerMode?: ProviderMode | "unknown";
  models: ModelSummary[];
  isLoading: boolean;
  isStale: boolean;
  defaultHost?: HostId;
  hosts: readonly HostId[];
};

export function useModelCatalog(options: {
  baseUrl: string;
  mock?: boolean;
  personId?: string;
  museOwner?: boolean;
  localOnly?: boolean;
  publish?: boolean;
  modalities?: readonly LlmModality[];
  sunoAudio?: {
    scope: readonly string[];
    headers: Record<string, string>;
    signal: AbortSignal;
  };
}): UseModelCatalogResult {
  const refresh = useStore($modelCatalogRefresh);
  const modalities = options.modalities ?? DEFAULT_MODALITIES;
  const localOnly = options.localOnly === true;
  const results = useQueries({
    queries: modalities.map((modality) => ({
      queryKey: [
        "model-catalog",
        options.baseUrl,
        options.personId ?? null,
        modality,
        refresh,
        options.mock === true,
        modality === "audio" ? (options.sunoAudio?.scope ?? null) : null,
      ],
      queryFn: () =>
        fetchCatalogModels(
          options.baseUrl,
          modality,
          fetch,
          options.mock === true,
          modality === "audio" ? options.sunoAudio : undefined,
          options.personId
        ),
      staleTime: ONE_HOUR_MS,
      retry: 1,
      enabled: !localOnly,
    })),
  });
  const isLoading = !localOnly && results.some((result) => result.isLoading);
  const failed = results.some((result) => result.isError);
  const serverStale = results.some((result) => result.data?.stale === true);
  const resultData: (FetchCatalogModelsResult | undefined)[] = results.map(
    // A failed refetch may still carry a previous person-specific action grant.
    (result) => (localOnly || result.isError ? undefined : result.data)
  );
  const modalityKey = modalities.join("\u0000");
  const usedFullFallback = !isLoading && resultData.length === 0;
  const merged = React.useMemo(() => {
    const uniqueModels = new Map<string, ModelSummary>();
    const modes = new Set(
      resultData.flatMap((data) =>
        data?.providerMode ? [data.providerMode] : []
      )
    );
    let contradictory = modes.size > 1;

    for (const [index, liveModels] of resultData.entries()) {
      // A live answer is authoritative even when it lists nothing: the checked-in
      // rows stand in only for a request that failed, never for one that
      // answered with no approved model.
      const catalogModels = liveModels
        ? liveModels.models
        : OFFLINE_MODELS.filter(
            (model) => model.outputModality === modalities[index]
          );
      for (const model of catalogModels) {
        // A model that emits more than one modality occurs in several
        // catalogs. Union their operations; prefer the entry whose modality
        // matches the request for display facts.
        const existing = uniqueModels.get(model.id);
        if (existing === undefined) {
          uniqueModels.set(model.id, model);
          continue;
        }
        const matchesModality = model.outputModality === modalities[index];
        const union = matchesModality
          ? mergeModelViews(model, existing)
          : mergeModelViews(existing, model);
        if (union === undefined) {
          contradictory = true;
        } else {
          uniqueModels.set(model.id, union);
        }
      }
    }

    return { models: [...uniqueModels.values()], contradictory };
  }, [isLoading, modalityKey, ...resultData]);
  // Catalogs that disagree on mode or operation cannot both be right. Serve
  // the checked-in rows and say the list is not live.
  const bundled = React.useMemo(() => [...OFFLINE_MODELS], []);
  const models = localOnly || merged.contradictory ? bundled : merged.models;

  const isStale =
    localOnly ||
    failed ||
    serverStale ||
    usedFullFallback ||
    merged.contradictory;
  const defaultHost = resultData.find(
    (data) => data?.defaultHost !== undefined
  )?.defaultHost;
  const hostsKey = resultData.flatMap((data) => data?.hosts ?? []).join(",");
  const hosts = React.useMemo(
    () => [...new Set(resultData.flatMap((data) => data?.hosts ?? []))],
    [hostsKey]
  );

  // Use only current server replies. A missing discovery host could be a
  // temporary outage, and a visible fallback model says nothing about setup.
  const providerMode =
    !(localOnly || isLoading) &&
    (merged.contradictory || resultData.every((data) => !data))
      ? "unknown"
      : resultData.find((data) => data?.providerMode !== undefined)
          ?.providerMode;
  const liveUnavailable =
    !options.mock &&
    (providerMode === "mock-only" || providerMode === "unconfigured");

  // Bind each setting to the response that actually supplies its operation.
  // A failed text refresh must not disable live image edits, or vice versa.
  const access = React.useMemo(() => {
    if (options.museOwner === undefined) {
      return;
    }
    const live = modalities.filter(
      (_, index) => !merged.contradictory && resultData[index] !== undefined
    );
    const initialModels: Partial<Record<LlmModality | "chat", string>> = {};
    for (const modality of live) {
      const current = resultData[modalities.indexOf(modality)];
      if (current?.initialModel) {
        initialModels[modality] = current.initialModel;
      }
      if (modality === "text" && current?.initialChatModel) {
        initialModels.chat = current.initialChatModel;
      }
    }
    const text = resultData[modalities.indexOf("text")]?.museActionStatus;
    const image = resultData[modalities.indexOf("image")]?.museActionStatus;
    return {
      owner: options.museOwner,
      initialModels,
      liveUnavailable,
      live,
      status: {
        nameText: text?.nameText,
        nameImage: text?.nameImage,
        findObjects: text?.findObjects,
        replace: image?.replace,
      },
    };
  }, [
    options.museOwner,
    liveUnavailable,
    modalityKey,
    merged.contradictory,
    ...resultData,
  ]);

  // Nodes read the catalog from the store, so the registry never has to close
  // over it. Publishing during render would tear other subscribers mid-commit.
  React.useEffect(() => {
    if (options.publish !== false) {
      publishModelCatalog({
        access,
        models,
        isLoading,
        isStale,
        defaultHost,
        hosts,
      });
    }
  }, [access, models, isLoading, isStale, defaultHost, hosts, options.publish]);

  return { models, isLoading, isStale, defaultHost, hosts, providerMode };
}
