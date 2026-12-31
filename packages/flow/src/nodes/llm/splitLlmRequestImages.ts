import type {
  LlmFieldsMessagePart,
  LlmRequestBody,
  LlmRequestFields,
} from "./types";

/**
 * Splits a text request into the JSON `fields` part and the image blobs it
 * sends as file parts. Each image part in `fields` keeps its place among the
 * text parts and holds the index of its blob in `images`. A JSON body with
 * base64 images made the browser build and encode megabytes of string on its
 * main thread before the request left.
 */
export function splitLlmRequestImages(body: LlmRequestBody): {
  fields: LlmRequestFields;
  images: Blob[];
} {
  const images: Blob[] = [];
  const [message] = body.messages;
  const content = message.content.map(
    (part): LlmFieldsMessagePart =>
      part.type === "text"
        ? part
        : { type: "image", image: images.push(part.image) - 1 }
  );
  return {
    fields: { ...body, messages: [{ role: message.role, content }] },
    images,
  };
}
