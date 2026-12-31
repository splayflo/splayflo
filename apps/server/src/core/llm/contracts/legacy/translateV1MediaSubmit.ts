import {
  type ContractRegistry,
  formatModelRef,
  type HostId,
  type InventoryConnection,
  isCameraTrajectory,
  parseModelRef,
  providerWithoutEndpoints,
  type ResolvedSetting,
  resolveOperation,
} from "@splayflo/models";
import type { SubmissionInput, SubmissionManifest } from "@splayflo/wire";
import { isRecord } from "@/types/typeguards";
export function translateV1MediaSubmit(args: {
  checkedFiles?: ReadonlyMap<
    number,
    import("@/core/llm/contracts/types").CheckedImage
  >;
  fields: unknown;
  files: readonly Blob[];
  registry: ContractRegistry;
  defaultHost: HostId;
  modality: "image" | "video";
}):
  | { ok: true; manifest: SubmissionManifest }
  | { ok: false; reason: "legacy_input_unrepresentable"; error: string } {
  const fail = (error: string) =>
    ({ ok: false, reason: "legacy_input_unrepresentable", error }) satisfies {
      ok: false;
      reason: "legacy_input_unrepresentable";
      error: string;
    };
  const fields = args.fields;
  const settingKeys =
    args.modality === "image"
      ? ["aspectRatio", "imageSize", "quality", "outputFormat", "seed"]
      : [
          "duration",
          "resolution",
          "aspectRatio",
          "generateAudio",
          "seed",
          "promptExpansionMode",
        ];
  if (
    !isRecord(fields) ||
    typeof fields.model !== "string" ||
    typeof fields.prompt !== "string" ||
    (fields.mock !== undefined && typeof fields.mock !== "boolean") ||
    Object.keys(fields).some(
      (key) =>
        ![
          "model",
          "prompt",
          "mock",
          ...(args.modality === "video" ? ["cameraTrajectory"] : []),
          ...settingKeys,
        ].includes(key)
    )
  ) {
    return fail("Unsupported legacy execution fields or roles");
  }
  if (args.modality === "video" && args.files.length > 1) {
    return fail("Legacy video has only one First image");
  }
  const unavailable = providerWithoutEndpoints(fields.model);
  if (unavailable) {
    return fail(unavailable.reason);
  }
  const modelRef = parseModelRef(fields.model)
    ? fields.model
    : formatModelRef(args.defaultHost, fields.model);
  const settings: ResolvedSetting[] = [];
  for (const key of settingKeys) {
    const value = fields[key];
    if (value === undefined) {
      continue;
    }
    if (
      typeof value !== "string" &&
      typeof value !== "number" &&
      typeof value !== "boolean"
    ) {
      return fail("Invalid legacy setting");
    }
    settings.push({ key, value, origin: "explicit" });
  }
  const role = args.modality === "image" ? "references" : "firstFrame";
  const connections: InventoryConnection[] = args.files.map((_, index) => ({
    inputKey: `legacy:image:${index}`,
    intent: { kind: "explicit", role },
    datatype: "image",
    shape: "scalar",
    materialization: "resolved",
    values: [
      {
        valueKey: `${index}`,
        datatype: "image",
        imageFacts: args.checkedFiles?.get(index),
      },
    ],
  }));
  const inputs: SubmissionInput[] = args.files.map((_, fileIndex) => ({
    kind: "image",
    inputKey: `legacy:image:${fileIndex}:0`,
    role,
    fileIndex,
  }));
  if (fields.prompt.trim()) {
    inputs.push({
      kind: "text",
      inputKey: "legacy:user",
      origin: "user",
      role: "prompt",
      text: fields.prompt,
    });
  }
  if (fields.cameraTrajectory !== undefined) {
    if (
      !isCameraTrajectory(fields.cameraTrajectory) ||
      typeof fields.duration !== "number" ||
      !Number.isFinite(fields.duration) ||
      fields.duration <= 0 ||
      args.files.length !== 1
    ) {
      return fail(
        "Legacy Camera requires valid poses, First image and frozen duration"
      );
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
            durationSeconds: fields.duration,
            keyframes: fields.cameraTrajectory,
          },
        },
      ],
    });
    inputs.push({
      kind: "cameraPath",
      inputKey: "legacy:camera:0",
      role: "cameraPath",
      durationSeconds: fields.duration,
      keyframes: fields.cameraTrajectory.map((pose) => ({ ...pose })),
    });
  }
  const plan = resolveOperation(args.registry, {
    modelRef,
    outputModality: args.modality,
    connections,
    user: fields.prompt,
    context: "",
    settings,
  });
  if (plan.state !== "ready") {
    return fail(plan.issues.map((issue) => issue.message).join(" "));
  }
  return {
    ok: true,
    manifest: {
      version: 2,
      modelRef,
      operationId: plan.operationId,
      outputModality: args.modality,
      contract: plan.contract,
      mock: fields.mock === true,
      inputs,
      settings: plan.settings,
    },
  };
}
