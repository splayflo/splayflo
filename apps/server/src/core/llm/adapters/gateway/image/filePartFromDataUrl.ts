import type { FilePart } from "ai";

/** A chat-path input image as the file part the model SDK sends. */
export function filePartFromDataUrl(source: string): FilePart {
  const separator = source.indexOf(",");
  if (!source.startsWith("data:") || separator < 0) {
    throw new Error("Gateway image input must be a base64 data URL");
  }

  const metadata = source.slice(5, separator);
  const typeSeparator = metadata.indexOf(";");
  const mediaType =
    typeSeparator < 0 ? metadata : metadata.slice(0, typeSeparator);
  if (mediaType === "" || !metadata.split(";").includes("base64")) {
    throw new Error("Gateway image input must be a base64 data URL");
  }

  const binary = atob(source.slice(separator + 1));
  return {
    type: "file",
    data: Uint8Array.from(binary, (character) => character.charCodeAt(0)),
    mediaType,
  };
}
