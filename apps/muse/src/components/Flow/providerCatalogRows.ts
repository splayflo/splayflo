import type { ModelCatalogState, UseModelCatalogResult } from "@splayflo/flow";
import {
  contractNodeKind,
  HOST_LABELS,
  MODEL_PROVIDER_IDS,
  type ModelSummary,
  sortModels,
} from "@splayflo/models";
import { SUNO_MUSIC_MODEL_REF } from "@splayflo/models/contracts/models/kie/sunoAudio";

const tasks = {
  text: "Text",
  image: "Image",
  audio: "Sound",
  video: "Video",
  chat: "Chat",
  model: "3D model",
};

const extraUses = new Map([
  ["depth-estimation", "Depth"],
  ["image-references", "Image references"],
  ["interpolate", "Interpolation"],
  ["music-generation", "Music"],
  ["segment", "Segmentation"],
  ["upscale", "Upscale"],
  ["video-camera", "Camera"],
  ["video-edit", "Video editing"],
  ["video-extend", "Video extension"],
  ["video-frames", "Frame animation"],
  ["video-keyframes", "Keyframes"],
  ["video-references", "Video references"],
  ["video-transition", "Transition"],
]);

type ProviderMode = UseModelCatalogResult["providerMode"];

/** A sample grant never implies that the same model can run live. */
function availability(
  model: ModelSummary,
  catalog: ModelCatalogState,
  mode: ProviderMode,
  samples: boolean
) {
  const ops = model.operationSummaries;
  if (
    !mode ||
    mode === "unknown" ||
    !ops?.length ||
    !catalog.access?.live.includes(model.outputModality)
  ) {
    return "Not checked";
  }
  if (!samples && (mode === "mock-only" || mode === "unconfigured")) {
    return "Not connected";
  }
  if (
    ops.some(
      (op) =>
        op.availability.state === "available" &&
        catalog.access?.live.includes(op.outputModality)
    )
  ) {
    return samples ? "Sample" : "Available";
  }
  const access = ops[0]?.availability;
  if (access?.state === "unavailable") {
    if (access.reason === "host-unconfigured") {
      return "Not connected";
    }
    if (access.reason === "person-denied") {
      return "No access";
    }
  }
  return "Unavailable";
}

function uses(model: ModelSummary) {
  const labels = new Set<string>();
  if (
    model.id !== SUNO_MUSIC_MODEL_REF &&
    contractNodeKind(model.id) !== "chat"
  ) {
    labels.add(tasks[model.outputModality]);
  }
  for (const op of model.operationProjection?.operations ?? []) {
    const extra = extraUses.get(op.operationId);
    if (extra) {
      labels.add(extra);
    }
    if (
      op.textPolicy.kind === "messages" &&
      op.textPolicy.conversation &&
      op.textPolicy.context === "system-message"
    ) {
      labels.add("Chat");
    }
  }
  return labels;
}

function defaults(model: ModelSummary, catalog: ModelCatalogState) {
  const result = new Set<string>();
  const access = catalog.access;
  if (!access?.live.includes(model.outputModality)) {
    return result;
  }
  for (const task of [
    "image",
    "video",
    "chat",
    "audio",
    "text",
  ] satisfies (keyof typeof tasks)[]) {
    if (access.initialModels?.[task] === model.id) {
      result.add(tasks[task]);
    }
  }
  if (model.id === SUNO_MUSIC_MODEL_REF) {
    result.add("Music");
  }
  for (const op of model.operationSummaries ?? []) {
    if (!access.live.includes(op.outputModality)) {
      continue;
    }
    const actions = op.museActions;
    if (actions?.replace === "default") {
      result.add("Replace");
    }
    if (actions?.nameText) {
      result.add("Text naming");
    }
    if (actions?.nameImage) {
      result.add("Image naming");
    }
    if (actions?.findObjects) {
      result.add("Find objects");
    }
  }
  return result;
}

/** Use the same reviewed rows as the card pickers. No provider discovery from the browser. */
export function providerCatalogRows(
  catalog: ModelCatalogState,
  mode: ProviderMode,
  samples: boolean
) {
  const models = catalog.models.filter(
    (model) => model.provider !== MODEL_PROVIDER_IDS.anthropic
  );
  const rows = sortModels(models, "name-a-z").map((model) => {
    const status = availability(model, catalog, mode, samples);
    const defaultsFor = defaults(model, catalog);
    const supported = uses(model);
    for (const action of defaultsFor) {
      supported.delete(action);
    }
    if (
      model.operationSummaries?.some(
        (op) => op.museActions?.replace === "eligible"
      )
    ) {
      supported.add("Replace");
    }
    return {
      id: model.id,
      name: model.name,
      vendor: model.provider,
      host: HOST_LABELS[model.host],
      defaults: [...defaultsFor],
      uses: [...supported],
      status,
      available: status === "Available" || status === "Sample",
    };
  });
  // Group by readiness, then by provider. Keep the starter service easy to find.
  return rows.sort(
    (a, b) =>
      Number(b.available) - Number(a.available) ||
      Number(b.host === HOST_LABELS.kie) - Number(a.host === HOST_LABELS.kie) ||
      a.host.localeCompare(b.host)
  );
}
