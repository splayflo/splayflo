import type { GenerationInputRef } from "./generationTypes";
import type {
  ContractRef,
  ResolvedSetting,
  SubmissionInput,
  SubmissionManifest,
} from "./operationSubmission";

type Camera = Extract<SubmissionInput, { kind: "cameraPath" }>;
type FrozenPlan = {
  modelRef: string;
  operationId: string;
  contract: ContractRef;
  settings: readonly ResolvedSetting[];
  assignments: readonly {
    role: SubmissionInput["role"];
    inputKey: string;
    connectionKey: string;
    valueKey: string;
    time?: number;
  }[];
};
type FreezeInventory = {
  connections: readonly {
    inputKey: string;
    values: readonly {
      valueKey: string;
      text?: string;
      cameraPath?: Pick<Camera, "durationSeconds" | "keyframes">;
    }[];
  }[];
  images: ReadonlyMap<string, GenerationInputRef>;
  videos: ReadonlyMap<string, GenerationInputRef>;
};
type FrozenSubmission = {
  version: 2;
  manifest: SubmissionManifest;
  assets: readonly { fileIndex: number; ref: GenerationInputRef }[];
};
export function freezeOperationSubmit<Plan extends FrozenPlan>(
  plan: Plan,
  inventory: FreezeInventory,
  mock: boolean,
  authored: {
    outputModality?: SubmissionManifest["outputModality"];
    user?: string;
    context?: string;
  } = {}
): FrozenSubmission {
  const assets: FrozenSubmission["assets"][number][] = [];
  const inputs: SubmissionInput[] = [];
  const fileIndexOf = (ref: GenerationInputRef): number => {
    let asset = assets.find((item) => item.ref.assetId === ref.assetId);
    if (!asset) {
      asset = { fileIndex: assets.length, ref: { ...ref } };
      assets.push(asset);
    }
    return asset.fileIndex;
  };
  if (authored.context?.trim()) {
    inputs.push({
      kind: "text",
      inputKey: "authored:context",
      role: "context",
      origin: "context",
      text: authored.context,
    });
  }
  if (authored.user?.trim()) {
    inputs.push({
      kind: "text",
      inputKey: "authored:user",
      role: "prompt",
      origin: "user",
      text: authored.user,
    });
  }
  for (const assignment of plan.assignments) {
    const value = inventory.connections
      .find((row) => row.inputKey === assignment.connectionKey)
      ?.values.find((item) => item.valueKey === assignment.valueKey);
    if (assignment.role === "cameraPath") {
      if (!value?.cameraPath) {
        throw new Error("Camera changed before freezing");
      }
      inputs.push({
        kind: "cameraPath",
        inputKey: assignment.inputKey,
        role: "cameraPath",
        durationSeconds: value.cameraPath.durationSeconds,
        keyframes: value.cameraPath.keyframes.map((pose) => ({ ...pose })),
      });
      continue;
    }
    if (assignment.role === "prompt") {
      if (!value?.text?.trim()) {
        throw new Error("Task text changed before freezing");
      }
      inputs.push({
        kind: "text",
        inputKey: assignment.inputKey,
        role: "prompt",
        origin: "input",
        text: value.text,
        group: {
          key: assignment.connectionKey,
          rank:
            inventory.connections.findIndex(
              (row) => row.inputKey === assignment.connectionKey
            ) + 1,
          label: `Input ${inventory.connections.findIndex((row) => row.inputKey === assignment.connectionKey) + 1}`,
        },
      });
      continue;
    }
    if (
      assignment.role === "sourceVideo" ||
      assignment.role === "referenceVideos"
    ) {
      const ref = inventory.videos.get(assignment.valueKey);
      if (!ref || ref.kind !== "video") {
        throw new Error("The resolved source video changed before freezing");
      }
      inputs.push({
        kind: "video",
        inputKey: assignment.inputKey,
        role: assignment.role,
        fileIndex: fileIndexOf(ref),
      });
      continue;
    }
    const ref = inventory.images.get(assignment.valueKey);
    if (
      !ref ||
      ref.kind !== "image" ||
      (assignment.role !== "sourceImage" &&
        assignment.role !== "references" &&
        assignment.role !== "firstFrame" &&
        assignment.role !== "lastFrame" &&
        assignment.role !== "messageImages" &&
        assignment.role !== "keyframes")
    ) {
      throw new Error("The resolved source image changed before freezing");
    }
    if (assignment.role === "keyframes") {
      if (assignment.time === undefined) {
        throw new Error("A keyframe lost its time before freezing");
      }
      inputs.push({
        kind: "image",
        inputKey: assignment.inputKey,
        role: "keyframes",
        fileIndex: fileIndexOf(ref),
        time: assignment.time,
      });
      continue;
    }
    inputs.push({
      kind: "image",
      inputKey: assignment.inputKey,
      role: assignment.role,
      fileIndex: fileIndexOf(ref),
    });
  }
  return {
    version: 2,
    manifest: {
      version: 2,
      modelRef: plan.modelRef,
      operationId: plan.operationId,
      outputModality: authored.outputModality ?? "image",
      contract: { ...plan.contract },
      mock,
      inputs,
      settings: plan.settings.map((setting) => ({ ...setting })),
    },
    assets,
  };
}
