import { isViewerMediaRef } from "../utils/isViewerMediaRef";
import type { ViewerMediaRef } from "../ViewerNode.types";

export type ViewerActionSet = {
  /** Text to write to the clipboard, when the payload has a textual source. */
  copyText?: string;
  /** Data URL of an image to write to the clipboard as bytes. */
  copyImageSrc?: string;
  /** Downloadable source plus the filename to save it under. */
  download?: { src: string; filename: string };
};

const SUBTYPE_EXTENSIONS: Record<string, string> = {
  jpeg: "jpg",
  mpeg: "mp3",
  "svg+xml": "svg",
};

/** The file type's subtype: the ref's `mime`, else the one a data URL names. */
function subtypeOf(ref: ViewerMediaRef): string | undefined {
  const fromMime =
    typeof ref.mime === "string"
      ? /^[^/]+\/([^;\s]+)/.exec(ref.mime)?.[1]
      : undefined;
  return fromMime ?? /^data:[^/]+\/([^;,]+)/.exec(ref.src)?.[1];
}

function filenameFor(ref: ViewerMediaRef): string {
  if (typeof ref.name === "string" && ref.name.includes(".")) {
    return ref.name;
  }

  const subtype = subtypeOf(ref);
  const extension =
    subtype === undefined ? "bin" : (SUBTYPE_EXTENSIONS[subtype] ?? subtype);
  return `viewer-${ref.kind}.${extension}`;
}

function stringifyJson(value: unknown): string | undefined {
  try {
    const serialized = JSON.stringify(value, null, 2);
    return typeof serialized === "string" ? serialized : undefined;
  } catch {
    return undefined;
  }
}

/** Maps a viewer payload to the header actions it supports. */
export function resolveViewerActions(
  datatype: string | null,
  value: unknown
): ViewerActionSet {
  if (datatype === null || value === undefined || value === null) {
    return {};
  }

  if (datatype === "text" || datatype === "markdown") {
    return typeof value === "string" ? { copyText: value } : {};
  }

  if (datatype === "json") {
    const copyText = stringifyJson(value);
    return copyText === undefined ? {} : { copyText };
  }

  if (datatype === "image" || datatype === "audio" || datatype === "video") {
    if (!isViewerMediaRef(value)) {
      return {};
    }

    const download = { src: value.src, filename: filenameFor(value) };

    return datatype === "image" && value.kind === "image"
      ? { copyImageSrc: value.src, download }
      : { download };
  }

  return {};
}
