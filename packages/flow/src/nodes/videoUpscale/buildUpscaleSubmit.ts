import type { RoutingOperation } from "@splayflo/models/contracts/types";
import type { SubmissionManifest } from "@splayflo/wire";
import type { PersistedOperationSubmit } from "@/nodes/llm/inputRouting/types";
import type { VideoMediaRef } from "./types";

/** One render's frozen submission: the source as file 0, the settings as sent. */
export function buildUpscaleSubmit(args: {
  operation: RoutingOperation;
  source: VideoMediaRef;
  settings: SubmissionManifest["settings"];
  mock: boolean;
}): PersistedOperationSubmit {
  return {
    version: 2,
    manifest: {
      version: 2,
      modelRef: args.operation.modelRef,
      operationId: args.operation.operationId,
      outputModality: "video",
      contract: { ...args.operation.contract },
      mock: args.mock,
      inputs: [
        {
          kind: "video",
          inputKey: "source:0",
          role: "sourceVideo",
          fileIndex: 0,
        },
      ],
      settings: args.settings.map((setting) => ({ ...setting })),
    },
    assets: [{ fileIndex: 0, ref: { ...args.source } }],
  };
}
