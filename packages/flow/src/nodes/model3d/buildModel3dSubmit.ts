import type { RoutingOperation } from "@splayflo/models/contracts/types";
import {
  MODEL3D_CREATION_REVISION,
  type ResolvedSetting,
  type SubmissionInput,
} from "@splayflo/wire";
import type { PersistedOperationSubmit } from "@/nodes/llm/inputRouting/types";
import type { Model3dSource } from "./types";

type ImageRef = Extract<Model3dSource, { kind: "picture" }>["image"];

function toResolvedSettings(
  settings: Readonly<Record<string, unknown>>
): ResolvedSetting[] {
  const resolved: ResolvedSetting[] = [];
  for (const [key, value] of Object.entries(settings)) {
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      resolved.push({ key, value, origin: "explicit" });
    }
  }
  return resolved;
}

/**
 * One run's frozen submission: the picture as file 0, the object (SAM only) as
 * the required prompt, the settings as sent. A blank object sends no prompt:
 * the card and the runner have refused it before this.
 */
export function buildModel3dSubmit(args: {
  operation: RoutingOperation;
  source: ImageRef;
  /** The authored SAM object or Meshy texture prompt. */
  object: string | null;
  settings: Readonly<Record<string, unknown>>;
  mock: boolean;
}): PersistedOperationSubmit {
  const inputs: SubmissionInput[] = [
    { kind: "image", inputKey: "source:0", role: "sourceImage", fileIndex: 0 },
  ];
  const prompt = args.object?.trim() ?? "";
  if (prompt !== "") {
    inputs.push({
      kind: "text",
      inputKey: "authored:user",
      role: "prompt",
      origin: "user",
      text: prompt,
    });
  }
  return {
    version: 2,
    model3dCreationRevision: MODEL3D_CREATION_REVISION,
    manifest: {
      version: 2,
      modelRef: args.operation.modelRef,
      operationId: args.operation.operationId,
      outputModality: "model",
      contract: { ...args.operation.contract },
      mock: args.mock,
      inputs,
      settings: toResolvedSettings(args.settings),
    },
    assets: [{ fileIndex: 0, ref: { ...args.source } }],
  };
}
