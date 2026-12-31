import { type ModelSummary, resolveOperation } from "@splayflo/models";
import {
  SEGMENT_IMAGE_MODEL,
  SEGMENT_IMAGE_OPERATION,
  SEGMENT_IMAGE_SETTINGS,
} from "@splayflo/models/contracts/models/fal/sam3Image";
import type { SubmissionManifest } from "@splayflo/wire";
import type { MediaRef } from "@/assets/types";
import { freezeOperationSubmit } from "@/nodes/llm/inputRouting/freezeOperationSubmit";
import { operationUnavailableReason } from "@/nodes/llm/operationUnavailableReason";

const settings = Object.entries(SEGMENT_IMAGE_SETTINGS).map(
  ([key, value]) =>
    ({
      key,
      value,
      origin: "explicit",
    }) satisfies SubmissionManifest["settings"][number]
);

export function planSegmentImage(
  models: readonly ModelSummary[],
  source: Extract<MediaRef, { kind: "image" }>,
  object: string,
  mock: boolean
) {
  const fail = (error: string) =>
    ({ ok: false, error }) satisfies {
      ok: false;
      error: string;
    };
  if (object.trim() === "") {
    return fail("Describe the object you want to find.");
  }
  const row = models.find(({ id }) => id === SEGMENT_IMAGE_MODEL);
  const projection = row?.operationProjection;
  const operation = projection?.operations.find(
    ({ operationId }) => operationId === SEGMENT_IMAGE_OPERATION
  );
  if (!(row && projection && operation)) {
    return fail("SAM 3 is unavailable.");
  }
  const unavailable = operationUnavailableReason(row);
  if (unavailable) {
    return fail(`SAM 3 is unavailable. ${unavailable}.`);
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
      modelRef: SEGMENT_IMAGE_MODEL,
      outputModality: "image",
      user: object.trim(),
      context: "",
      settings,
      connections: [connection],
    }
  );
  if (plan.state !== "ready") {
    return fail(plan.issues.map(({ message }) => message).join(" "));
  }
  const input = freezeOperationSubmit(
    plan,
    {
      connections: [connection],
      images: new Map([["source:0", source]]),
      videos: new Map(),
    },
    mock,
    { user: object.trim(), outputModality: "image" }
  );
  return {
    ok: true,
    input,
    modelName: row.name,
    operation: operation.operationId,
  } satisfies {
    ok: true;
    input: typeof input;
    modelName: string;
    operation: string;
  };
}
