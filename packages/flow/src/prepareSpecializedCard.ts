import type { prepareSpecializedCard as Prepare } from "./headless.d";
import { buildModel3dSubmit } from "./nodes/model3d/buildModel3dSubmit";
import { checkModel3dSettings } from "./nodes/model3d/checkModel3dSettings";
import { MODEL3D_MODEL_REFS } from "./nodes/model3d/constants";
import { effectiveModel3dSettings } from "./nodes/model3d/effectiveModel3dSettings";
import { model3dPictureProblem } from "./nodes/model3d/model3dPictureProblem";
import { model3dSubmissionSettings } from "./nodes/model3d/model3dSubmissionSettings";
import { readModel3dData } from "./nodes/model3d/readModel3dData";
import { buildUpscaleSubmit } from "./nodes/videoUpscale/buildUpscaleSubmit";
import { UPSCALE_MODELS } from "./nodes/videoUpscale/constants";
import { planUpscaleRender } from "./nodes/videoUpscale/planUpscaleRender";
import { readVideoUpscaleData } from "./nodes/videoUpscale/readVideoUpscaleData";

export const prepareSpecializedCard: typeof Prepare = (
  kind,
  data,
  source,
  model,
  mock
) => {
  const refused = (message: string) => ({
    kind: "refused" as const,
    code: "invalid_input",
    message,
  });
  if (kind === "videoUpscale") {
    const state = readVideoUpscaleData(data);
    const op = model.selectionPolicy.outputs.find(
      (o) => o.modality === "video"
    )?.defaultOperationId;
    const operation = model.operations.find((o) => o.operationId === op);
    if (
      !(operation && UPSCALE_MODELS.includes(state.modelRef)) ||
      source?.kind !== "video"
    ) {
      return refused("Choose an approved upscaler and connect one video.");
    }
    const planned = planUpscaleRender(
      {
        operation,
        projection: model,
        availability: { state: "available" },
        modelName: model.modelRef,
      },
      state.settings,
      source
    );
    return planned.issue !== null
      ? refused(planned.issue)
      : {
          kind: "ready",
          generateSeed: false,
          frozen: buildUpscaleSubmit({
            operation,
            source,
            settings: planned.settings,
            mock,
          }),
        };
  }
  const state = readModel3dData(data);
  const operation = model.operations.find(
    (o) => o.operationId === "model-from-image"
  );
  if (
    !operation ||
    state.modelRef !== model.modelRef ||
    source?.kind !== "image"
  ) {
    return refused("Choose an approved model and connect one picture.");
  }
  const problem = model3dPictureProblem(
    { kind: "picture", image: source },
    state.modelRef
  );
  if (problem) {
    return refused(problem);
  }
  const meshy = state.modelRef === MODEL3D_MODEL_REFS.meshy;
  const settings = effectiveModel3dSettings(
    state.settings,
    meshy ? state.meshySettings : undefined
  );
  const check = checkModel3dSettings(state.modelRef, settings);
  if (!check.ok) {
    return refused(check.reason);
  }
  const sam = state.modelRef === MODEL3D_MODEL_REFS.sam;
  const object = sam
    ? settings.object
    : meshy && settings.shouldTexture && settings.textureModel !== "meshy-n1"
      ? (settings.texturePrompt ?? null)
      : null;
  return {
    kind: "ready",
    generateSeed: sam,
    frozen: buildModel3dSubmit({
      operation,
      source,
      object,
      settings: model3dSubmissionSettings(state.modelRef, settings),
      mock,
    }),
  };
};
