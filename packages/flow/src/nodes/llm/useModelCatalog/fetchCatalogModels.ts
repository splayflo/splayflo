import {
  type HostId,
  isHostId,
  type LlmModality,
  MODEL_CATALOG_VERSION,
  type ModelSummary,
} from "@splayflo/models";
import { isSunoAudioModelRef } from "@splayflo/models/contracts/models/kie/sunoAudio";
import {
  PERSON_HEADER,
  SUNO_AUDIO_CAPABILITY,
  SUNO_AUDIO_HEADER,
} from "@splayflo/wire";
import type { MuseActionStatus, ProviderMode } from "@/stores/modelCatalog";
import { isRecord } from "@/utils/isRecord";
import { CATALOG_REQUEST_MS } from "./constants";
import { isModelSummary } from "./isModelSummary";

type FetchFn = (
  input: RequestInfo | URL,
  init?: RequestInit
) => Promise<Response>;

export type FetchCatalogModelsResult = {
  providerMode?: ProviderMode;
  initialModel?: string;
  initialChatModel?: string;
  museActionStatus?: MuseActionStatus;
  models: ModelSummary[];
  stale: boolean;
  defaultHost?: HostId;
  hosts: readonly HostId[];
};

export async function fetchCatalogModels(
  baseUrl: string,
  outputModality: LlmModality,
  fetchFn: FetchFn = fetch,
  mock = false,
  sunoAudio?: { headers: Record<string, string>; signal: AbortSignal },
  personId?: string
): Promise<FetchCatalogModelsResult> {
  // The deadline covers the whole reply, body included. Running out throws
  // like any other failure, so useModelCatalog retries once and falls back.
  const response = await fetchFn(
    `${baseUrl}/api/llm/models?outputModality=${outputModality}${mock ? "&mock=true" : ""}`,
    {
      ...(personId || sunoAudio
        ? {
            credentials: "include",
            headers: {
              ...(personId ? { [PERSON_HEADER]: personId } : {}),
              ...(sunoAudio
                ? {
                    ...sunoAudio.headers,
                    [SUNO_AUDIO_HEADER]: SUNO_AUDIO_CAPABILITY,
                  }
                : {}),
            },
          }
        : {}),
      signal: sunoAudio
        ? AbortSignal.any([
            sunoAudio.signal,
            AbortSignal.timeout(CATALOG_REQUEST_MS),
          ])
        : AbortSignal.timeout(CATALOG_REQUEST_MS),
    }
  );
  if (!response.ok) {
    throw new Error(`Model catalog request failed: ${response.status}`);
  }
  const payload: unknown = await response.json();
  if (!isRecord(payload)) {
    throw new Error("Model catalog response is not an object");
  }
  if (payload.catalogVersion !== MODEL_CATALOG_VERSION) {
    throw new Error(
      `Model catalog version mismatch: expected ${MODEL_CATALOG_VERSION}, got ${String(payload.catalogVersion)}`
    );
  }
  const models = payload.models;
  if (!Array.isArray(models)) {
    throw new Error("Model catalog response missing models array");
  }
  // All valid or none: a `filter` here yields a partial catalog, which is the
  // failure mode this design exists to prevent.
  if (!models.every(isModelSummary)) {
    throw new Error("Model catalog response contains an unreadable model");
  }
  const { providerMode } = payload;
  if (
    providerMode !== undefined &&
    providerMode !== "mock-only" &&
    providerMode !== "unconfigured" &&
    providerMode !== "configured"
  ) {
    throw new Error("Model catalog contains an unreadable provider mode");
  }
  let museActionStatus: MuseActionStatus | undefined;
  if (payload.museActionStatus !== undefined) {
    const status = payload.museActionStatus;
    const valid = (value: unknown) =>
      value === "off" || value === "configured" || value === "invalid";
    if (
      !(
        isRecord(status) &&
        valid(status.nameText) &&
        valid(status.nameImage) &&
        valid(status.findObjects) &&
        valid(status.replace)
      )
    ) {
      throw new Error("Model catalog contains an unreadable action status");
    }
    museActionStatus = {
      nameText: status.nameText,
      nameImage: status.nameImage,
      findObjects: status.findObjects,
      replace: status.replace,
    };
  }
  const defaultHost =
    typeof payload.defaultHost === "string" && isHostId(payload.defaultHost)
      ? payload.defaultHost
      : undefined;
  const hosts: HostId[] = [];
  if (Array.isArray(payload.hosts)) {
    for (const host of payload.hosts) {
      if (
        isRecord(host) &&
        typeof host.id === "string" &&
        isHostId(host.id) &&
        host.error === undefined
      ) {
        hosts.push(host.id);
      }
    }
  }
  const offered = models.filter(
    ({ id }) => !isSunoAudioModelRef(id) || sunoAudio !== undefined
  );
  function initial(ref: unknown, chat = false) {
    if (ref === undefined) {
      return;
    }
    if (
      typeof ref !== "string" ||
      (chat && outputModality !== "text") ||
      !offered.some(
        (model) => model.id === ref && model.outputModality === outputModality
      )
    ) {
      throw new Error("Model catalog contains an incompatible default");
    }
    return ref;
  }
  return {
    models: offered,
    initialModel: initial(payload.initialModel),
    initialChatModel: initial(payload.initialChatModel, true),
    stale: payload.stale === true,
    ...(providerMode === undefined ? {} : { providerMode }),
    ...(museActionStatus ? { museActionStatus } : {}),
    ...(defaultHost === undefined ? {} : { defaultHost }),
    hosts,
  };
}
