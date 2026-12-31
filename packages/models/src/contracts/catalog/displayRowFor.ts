import { ANTHROPIC_MODELS } from "@splayflo/models/anthropicModels";
import openrouterTextDiscovery from "@splayflo/models/contracts/fixtures/openrouterTextDiscovery.json";
import openrouterTextDiscovery20261023 from "@splayflo/models/contracts/fixtures/openrouterTextDiscovery2026-10-23.json";
import vercelTextDiscovery from "@splayflo/models/contracts/fixtures/vercelTextDiscovery.json";
import vercelTextDiscovery20261016 from "@splayflo/models/contracts/fixtures/vercelTextDiscovery2026-10-16.json";
import vercelTextDiscovery20261023 from "@splayflo/models/contracts/fixtures/vercelTextDiscovery2026-10-23.json";
import vercelTextDiscovery20261124 from "@splayflo/models/contracts/fixtures/vercelTextDiscovery2026-11-24.json";
import type { HostedModelContract } from "@splayflo/models/contracts/types";
import { FAL_MODELS } from "@splayflo/models/falModels";
import { normalizeGatewayModel } from "@splayflo/models/normalizeGatewayModel";
import { normalizeModels } from "@splayflo/models/normalizeModels";
import { parseModelRef } from "@splayflo/models/refs/parseModelRef";
import type { LlmModality, ModelSummary } from "@splayflo/models/types";

/**
 * Display facts for one approved model, from checked-in data only: the fal
 * picker table, the Claude table, captured text discovery, or the record's
 * own name. Anything unpublished stays 0, the catalog's existing "unknown"
 * value.
 */
export function displayRowFor(
  record: HostedModelContract,
  modality: LlmModality,
  hasImageInput: boolean
): ModelSummary | undefined {
  const ref = parseModelRef(record.modelRef);
  if (!ref) {
    return undefined;
  }
  const fal =
    ref.host === "fal"
      ? FAL_MODELS.find((entry) => entry.id === ref.modelId)
      : undefined;
  if (fal) {
    return {
      id: record.modelRef,
      name: fal.name,
      provider: fal.vendor,
      host: "fal",
      outputModality: modality,
      inputModalities: fal.image === undefined ? ["text"] : ["text", "image"],
      contextLength: 0,
      promptPrice: 0,
      completionPrice: 0,
      imagePrice: 0,
      createdAt: fal.createdAt,
      supportsReasoning: false,
      capabilities: fal.capabilities,
    };
  }
  const claude =
    ref.host === "anthropic" && modality === "text"
      ? ANTHROPIC_MODELS.find((entry) => entry.id === ref.modelId)
      : undefined;
  if (claude) {
    return {
      id: record.modelRef,
      name: claude.name,
      provider: "anthropic",
      host: "anthropic",
      outputModality: modality,
      inputModalities: hasImageInput ? ["text", "image"] : ["text"],
      contextLength: claude.contextLength,
      promptPrice: claude.promptPrice,
      completionPrice: claude.completionPrice,
      imagePrice: 0,
      createdAt: 0,
      supportsReasoning: true,
      capabilities: {
        path: "chat",
        acceptsImageInput: hasImageInput,
        supportsMask: false,
        settings: [],
        imageInputSource: "docs",
        settingsSource: "docs",
      },
    };
  }
  if (modality === "text" && ref.host !== "anthropic") {
    const discovered =
      ref.host === "vercel"
        ? [
            ...vercelTextDiscovery.data,
            ...vercelTextDiscovery20261016.data,
            ...vercelTextDiscovery20261023.data,
            ...vercelTextDiscovery20261124.data,
          ].flatMap((raw) => {
            const model = normalizeGatewayModel(raw);
            return model ? [model] : [];
          })
        : normalizeModels([
            ...openrouterTextDiscovery.data,
            ...openrouterTextDiscovery20261023.data,
          ]);
    const model = discovered.find((entry) => entry.id === ref.modelId);
    if (model) {
      return { ...model, id: record.modelRef, host: ref.host };
    }
  }
  const hasVideoInput = record.operations.some(
    (operation) =>
      operation.inputs.referenceVideos !== undefined ||
      operation.inputs.sourceVideo !== undefined
  );
  const hasTextInput = record.operations.some(
    (operation) => operation.textPolicy.kind !== "none"
  );
  return {
    id: record.modelRef,
    name: record.display.name,
    provider: record.display.vendor ?? ref.modelId.split("/")[0] ?? ref.host,
    host: ref.host,
    outputModality: modality,
    inputModalities: [
      ...(hasTextInput ? ["text"] : []),
      ...(hasImageInput ? ["image"] : []),
      ...(hasVideoInput ? ["video"] : []),
    ],
    contextLength: 0,
    promptPrice: 0,
    completionPrice: 0,
    imagePrice: 0,
    createdAt: 0,
    supportsReasoning: false,
    capabilities: {
      path: modality === "text" ? "chat" : modality,
      acceptsImageInput: hasImageInput,
      supportsMask: false,
      settings: [],
      imageInputSource: "docs",
      settingsSource: "docs",
    },
  };
}
