import type { MediaSubmitTransportInput } from "@splayflo/flow";
import { appendMediaPart } from "./appendMediaPart";

/**
 * The multipart body of a job submit: the scalar fields as one JSON `fields`
 * part, each input image as its own file part (`image` for a video's start
 * frame, one `images` part per reference image). The browser streams file
 * parts from where they are stored; a JSON body would base64 them on the
 * main thread.
 */
export function jobSubmitForm(input: MediaSubmitTransportInput): FormData {
  const form = new FormData();
  if (input.version === 2) {
    form.append("fields", JSON.stringify(input.manifest));
    for (const file of input.files) {
      appendMediaPart(form, "files", file);
    }
    return form;
  }
  if (input.modality === "image") {
    form.append(
      "fields",
      JSON.stringify({
        model: input.model,
        prompt: input.prompt,
        ...(input.settings?.aspectRatio === undefined
          ? {}
          : { aspectRatio: input.settings.aspectRatio }),
        ...(input.settings?.imageSize === undefined
          ? {}
          : { imageSize: input.settings.imageSize }),
        ...(input.settings?.quality === undefined
          ? {}
          : { quality: input.settings.quality }),
        ...(input.settings?.outputFormat === undefined
          ? {}
          : { outputFormat: input.settings.outputFormat }),
        ...(input.settings?.seed === undefined
          ? {}
          : { seed: input.settings.seed }),
        ...(input.mock ? { mock: true } : {}),
      })
    );
    for (const image of input.images) {
      appendMediaPart(form, "images", image);
    }
    return form;
  }
  form.append(
    "fields",
    JSON.stringify({
      model: input.model,
      prompt: input.prompt,
      ...(input.cameraTrajectory === undefined
        ? {}
        : { cameraTrajectory: input.cameraTrajectory }),
      ...(input.settings?.duration === undefined
        ? {}
        : { duration: input.settings.duration }),
      ...(input.settings?.resolution === undefined
        ? {}
        : { resolution: input.settings.resolution }),
      ...(input.settings?.aspectRatio === undefined
        ? {}
        : { aspectRatio: input.settings.aspectRatio }),
      ...(input.settings?.promptExpansionMode === undefined
        ? {}
        : { promptExpansionMode: input.settings.promptExpansionMode }),
      ...(input.settings?.generateAudio === undefined
        ? {}
        : { generateAudio: input.settings.generateAudio }),
      ...(input.settings?.seed === undefined
        ? {}
        : { seed: input.settings.seed }),
      ...(input.mock ? { mock: true } : {}),
    })
  );
  if (input.image !== undefined) {
    appendMediaPart(form, "image", input.image);
  }
  return form;
}
