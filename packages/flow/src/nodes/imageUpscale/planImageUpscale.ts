import {
  contractNodeKind,
  type ModelSummary,
  resolveOperation,
} from "@splayflo/models";
import type { SubmissionManifest } from "@splayflo/wire";
import { toMediaRef } from "@/assets/toMediaRef";
import type { MediaRef } from "@/assets/types";
import { freezeOperationSubmit } from "@/nodes/llm/inputRouting/freezeOperationSubmit";
import { isRecord } from "@/utils/isRecord";
import { DEFAULT_IMAGE_UPSCALE_MODEL } from "./constants";

export function imageUpscaleSource(
  payload: unknown
): Extract<MediaRef, { kind: "image" }> | null {
  const value = Array.isArray(payload)
    ? payload.length === 1
      ? payload[0]
      : null
    : payload;
  const ref = toMediaRef(value);
  return ref?.kind === "image" ? ref : null;
}

export function planImageUpscale(
  models: readonly ModelSummary[],
  data: Record<string, unknown>,
  source: Extract<MediaRef, { kind: "image" }>,
  mock: boolean
) {
  const modelRef =
    typeof data.modelRef === "string" && data.modelRef
      ? data.modelRef
      : DEFAULT_IMAGE_UPSCALE_MODEL;
  const row = models.find(
    (item) =>
      item.id === modelRef && contractNodeKind(item.id) === "imageUpscale"
  );
  const projection = row?.operationProjection;
  const operationId = projection?.selectionPolicy.outputs.find(
    (output) => output.modality === "image"
  )?.defaultOperationId;
  const operation = projection?.operations.find(
    (item) => item.operationId === operationId
  );
  if (!(row && projection && operation)) {
    return {
      ok: false,
      error: "The saved image upscaler is unavailable.",
    } satisfies { ok: false; error: string };
  }
  const summary = row.operationSummaries?.find(
    (item) => item.operationId === operation.operationId
  );
  if (summary?.availability.state === "unavailable") {
    return {
      ok: false,
      error: `Model unavailable: ${summary.availability.reason}.`,
    } satisfies { ok: false; error: string };
  }
  const raw = isRecord(data.settings) ? data.settings : {};
  const allowed = Object.keys(operation.settings);
  if (Object.keys(raw).some((key) => !allowed.includes(key))) {
    return {
      ok: false,
      error: "Unsupported image upscale setting. Reset settings to continue.",
    } satisfies { ok: false; error: string };
  }
  const settings: SubmissionManifest["settings"][number][] = [];
  for (const key of allowed) {
    const value = raw[key];
    if (value === undefined) {
      continue;
    }
    if (typeof value !== "number" && typeof value !== "string") {
      return { ok: false, error: "Invalid image upscale setting." } satisfies {
        ok: false;
        error: string;
      };
    }
    settings.push({ key, value, origin: "explicit" });
  }
  const connection = {
    inputKey: "source",
    datatype: "image",
    shape: "scalar",
    intent: { kind: "automatic" },
    materialization: "resolved",
    values: [
      {
        valueKey: "source:0",
        datatype: "image",
        imageFacts: {
          mime: source.mime,
          bytes: source.size,
          width: source.width,
          height: source.height,
        },
      },
    ],
  } satisfies Parameters<typeof resolveOperation>[1]["connections"][number];
  const plan = resolveOperation(
    {
      lookupApprovedModel: (ref) =>
        ref === projection.modelRef ? projection : undefined,
    },
    {
      modelRef,
      outputModality: "image",
      user: "",
      context: "",
      settings,
      connections: [connection],
    }
  );
  if (plan.state !== "ready") {
    return {
      ok: false,
      error: plan.issues.map((issue) => issue.message).join(" "),
    } satisfies { ok: false; error: string };
  }
  return {
    ok: true,
    modelRef,
    modelName: row.name,
    operation,
    input: freezeOperationSubmit(
      plan,
      {
        connections: [connection],
        images: new Map([["source:0", source]]),
        videos: new Map(),
      },
      mock
    ),
  } satisfies {
    ok: true;
    modelRef: string;
    modelName: string;
    operation: typeof operation;
    input: ReturnType<typeof freezeOperationSubmit>;
  };
}
