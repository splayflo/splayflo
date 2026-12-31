import { llmMockEnabled } from "@splayflo/uikit";
import type { MediaRef } from "@/assets/types";
import { resolveSubmissionFiles } from "./inputRouting/resolveSubmissionFiles";
import type { MediaSubmitTransportInput } from "./types";
import type { PersistedMediaSubmitInput } from "./video/types";

/**
 * Turns a frozen submit input into what the adapter sends, reading each
 * source from the asset store. Null when any source is gone: the run then
 * takes the cancel path, since an earlier attempt may have reached the
 * server. `mock` is the value frozen at Run; a submit saved before that
 * field existed reads the toggle, as it did then.
 */
export async function toSubmitTransportInput(
  input: PersistedMediaSubmitInput,
  resolveSource: (ref: MediaRef) => Promise<Blob | null>
): Promise<MediaSubmitTransportInput | null> {
  if (input.version === 2) {
    const files = await resolveSubmissionFiles(input, resolveSource);
    return files === null
      ? null
      : {
          version: 2,
          manifest: input.manifest,
          files,
          ...(input.model3dCreationRevision === undefined
            ? {}
            : { model3dCreationRevision: input.model3dCreationRevision }),
        };
  }
  const mock = input.mock ?? llmMockEnabled();
  if ("sources" in input) {
    const images: Blob[] = [];
    for (const source of input.sources) {
      const blob = await resolveSource(source);
      if (blob === null) {
        return null;
      }
      images.push(blob);
    }
    return {
      modality: "image",
      model: input.model,
      prompt: input.prompt,
      images,
      ...(input.settings === undefined ? {} : { settings: input.settings }),
      mock,
    };
  }

  let image: Blob | undefined;
  if (input.source !== undefined) {
    const blob = await resolveSource(input.source);
    if (blob === null) {
      return null;
    }
    image = blob;
  }
  return {
    modality: "video",
    model: input.model,
    prompt: input.prompt,
    ...(image === undefined ? {} : { image }),
    ...(input.cameraTrajectory === undefined
      ? {}
      : { cameraTrajectory: input.cameraTrajectory }),
    ...(input.settings === undefined ? {} : { settings: input.settings }),
    mock,
  };
}
