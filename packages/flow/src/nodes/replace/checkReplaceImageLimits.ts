import { resolveOperation } from "@splayflo/models";
import type {
  ResolvedSetting,
  RoutingOperation,
} from "@splayflo/models/contracts/types";
import type { ReplaceImage } from "./types";

/** Check exactly the selected action, including host and provider limits. Never transcode to fit. */
export function checkReplaceImageLimits(
  operation: RoutingOperation,
  images: readonly ReplaceImage[],
  user: string,
  settings: readonly ResolvedSetting[]
): void {
  const { modelRef, selectionPolicy } = operation;
  const role =
    operation.output.datatype === "image" ? "references" : "messageImages";
  const plan = resolveOperation(
    {
      lookupApprovedModel: () => ({
        modelRef,
        selectionPolicy,
        operations: [operation],
      }),
    },
    {
      modelRef,
      outputModality: operation.output.datatype,
      settings,
      user,
      context: "",
      connections: images.map((image, index) => ({
        inputKey: String(index),
        intent: { kind: "explicit", role },
        shape: "scalar",
        datatype: "image",
        materialization: "resolved",
        values: [
          {
            valueKey: image.assetId,
            datatype: "image",
            imageFacts: {
              mime: image.mime,
              bytes: image.size,
              width: image.width,
              height: image.height,
            },
          },
        ],
      })),
    }
  );
  if (plan.state !== "ready") {
    const issue = plan.issues[0];
    const index = Number.parseInt(issue?.inputKeys[0] ?? "", 10);
    const label =
      index > 0
        ? `Replacement reference ${index}`
        : role === "references" && index === 0
          ? "Annotated replacement image"
          : "Source image";
    throw new Error(
      issue?.code === "media_invalid"
        ? `${label}: ${issue.message}`
        : (issue?.message ?? "The selected model cannot accept these images.")
    );
  }
}
