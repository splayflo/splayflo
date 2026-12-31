import { HOST_IDS, HOST_LABELS, MODEL_HOST_IDS } from "./constants";
import type { HostId } from "./types";

type CatalogOnlyProvider = {
  kind: "catalog-only";
  id: "openai";
  label: string;
  reason: string;
};

type Provider =
  | { kind: "host"; id: HostId; label: string }
  | CatalogOnlyProvider;

/** The directory can describe a provider before it has a routable HostId. */
export const PROVIDER_DIRECTORY: readonly Provider[] = [
  ...[
    MODEL_HOST_IDS.kie,
    ...HOST_IDS.filter((id) => id !== MODEL_HOST_IDS.kie),
  ].map(
    (id) => ({ kind: "host", id, label: HOST_LABELS[id] }) satisfies Provider
  ),
  {
    kind: "catalog-only",
    id: "openai",
    label: "OpenAI",
    reason:
      "Muse has no direct OpenAI models yet. Use a model through its listed provider.",
  },
];

/** Reserve the direct prefix without taking over vendor IDs such as openai/model. */
export function providerWithoutEndpoints(value: string) {
  const id = value.split(":", 1)[0]?.trim().toLowerCase();
  return PROVIDER_DIRECTORY.find(
    (provider): provider is CatalogOnlyProvider =>
      provider.kind === "catalog-only" && provider.id === id
  );
}
