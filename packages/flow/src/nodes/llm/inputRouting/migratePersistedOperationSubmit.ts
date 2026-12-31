import {
  type InventoryConnection,
  type ResolvedSetting,
  type RoutingModel,
  resolveOperation,
} from "@splayflo/models";
import type {
  PersistedImageSubmitInput,
  PersistedVideoSubmitInput,
} from "@/nodes/llm/video/types";
import { freezeOperationSubmit } from "./freezeOperationSubmit";
import type { InputInventory, PersistedOperationSubmit } from "./types";
/** Migrates intent only: caller preserves job identity, context, barriers and recovery. */
export function migratePersistedOperationSubmit(
  input:
    | PersistedImageSubmitInput
    | PersistedVideoSubmitInput
    | PersistedOperationSubmit,
  modality: "image" | "video",
  projection: RoutingModel,
  mockFallback: boolean,
  alphaByAssetId?: ReadonlyMap<string, boolean>
):
  | { ok: true; input: PersistedOperationSubmit }
  | { ok: false; error: string } {
  if (input.version === 2) {
    return { ok: true, input };
  }
  const fail = (message: string) =>
    ({
      ok: false,
      error: `legacy_input_unrepresentable: ${message}`,
    }) satisfies { ok: false; error: string };
  const allowed =
    modality === "image"
      ? ["version", "model", "prompt", "sources", "settings", "mock"]
      : [
          "version",
          "model",
          "prompt",
          "source",
          "cameraTrajectory",
          "settings",
          "mock",
        ];
  if (Object.keys(input).some((key) => !allowed.includes(key))) {
    return fail("Unknown legacy execution intent");
  }
  const sources =
    "sources" in input ? input.sources : input.source ? [input.source] : [];
  const role = modality === "image" ? "references" : "firstFrame";
  const images: InputInventory["images"] = new Map(
    sources.map((ref, index) => [`${index}`, ref])
  );
  const connections: InventoryConnection[] = sources.map((ref, index) => ({
    inputKey: `legacy:image:${index}`,
    intent: { kind: "explicit", role },
    datatype: "image",
    shape: "scalar",
    materialization: "resolved",
    values: [
      {
        valueKey: `${index}`,
        datatype: "image",
        imageFacts: {
          mime: ref.mime,
          bytes: ref.size,
          ...(ref.kind === "image"
            ? { width: ref.width, height: ref.height }
            : {}),
          alpha: alphaByAssetId?.get(ref.assetId),
        },
      },
    ],
  }));
  const settings: ResolvedSetting[] = [];
  for (const [key, value] of Object.entries(input.settings ?? {})) {
    if (value === undefined) {
      continue;
    }
    if (
      typeof value !== "number" &&
      typeof value !== "string" &&
      typeof value !== "boolean"
    ) {
      return fail("Invalid setting");
    }
    settings.push({ key, value, origin: "explicit" });
  }
  if ("cameraTrajectory" in input && input.cameraTrajectory !== undefined) {
    const duration = input.settings?.duration;
    if (typeof duration !== "number" || sources.length !== 1) {
      return fail("Camera duration or First image missing");
    }
    connections.push({
      inputKey: "legacy:camera",
      intent: { kind: "explicit", role: "cameraPath" },
      datatype: "cameraPath",
      shape: "scalar",
      materialization: "resolved",
      values: [
        {
          valueKey: "camera",
          datatype: "cameraPath",
          cameraPath: {
            durationSeconds: duration,
            keyframes: input.cameraTrajectory,
          },
        },
      ],
    });
  }
  const plan = resolveOperation(
    {
      lookupApprovedModel: (ref) =>
        ref === projection.modelRef ? projection : undefined,
    },
    {
      modelRef: input.model,
      outputModality: modality,
      connections,
      user: input.prompt,
      context: "",
      settings,
    }
  );
  if (plan.state !== "ready") {
    return fail(plan.issues.map((issue) => issue.message).join(" "));
  }
  return {
    ok: true,
    input: freezeOperationSubmit(
      plan,
      { connections, images, videos: new Map() },
      input.mock ?? mockFallback,
      { outputModality: modality, user: input.prompt }
    ),
  };
}
