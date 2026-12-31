import { MAX_IMPORTED_TEXT_BYTES } from "@/textFiles/constants";
import { MAX_IMPORTED_MEDIA_BYTES, UNSUPPORTED_MEDIA_HINTS } from "./constants";
import type { RejectedFile } from "./types";

const BYTES_PER_KB = 1024;
const BYTES_PER_MB = 1024 * 1024;

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot).toLowerCase();
}

function unsupportedLine(names: readonly string[]): string {
  const hinted: string[] = [];
  const unhinted: string[] = [];
  for (const name of names) {
    const hint = UNSUPPORTED_MEDIA_HINTS[extensionOf(name)];
    if (hint === undefined) {
      unhinted.push(name);
    } else {
      hinted.push(hint);
    }
  }

  const parts: string[] = [];
  if (hinted.length > 0) {
    parts.push([...new Set(hinted)].join(". "));
  }
  if (unhinted.length > 0) {
    parts.push(`Unsupported file type: ${unhinted.join(", ")}`);
  }
  return parts.join(". ");
}

/**
 * One sentence per reason, for the `notify` prop. Null when nothing was
 * rejected, so callers need no emptiness check of their own.
 *
 * A named hint beats the generic line whenever we recognise the extension: a
 * dead end that says "export as JPEG" is an instruction, and one that says
 * "unsupported file type" is a shrug.
 */
export function mediaRejectionMessage(
  rejected: readonly RejectedFile[]
): string | null {
  if (rejected.length === 0) {
    return null;
  }

  const lines: string[] = [];
  const unsupported = rejected
    .filter((entry) => entry.reason === "unsupported-type")
    .map((entry) => entry.name);
  const tooLarge = rejected
    .filter((entry) => entry.reason === "too-large")
    .map((entry) => entry.name);
  const textTooLarge = rejected
    .filter((entry) => entry.reason === "text-too-large")
    .map((entry) => entry.name);
  const directories = rejected
    .filter((entry) => entry.reason === "directory")
    .map((entry) => entry.name);

  if (unsupported.length > 0) {
    lines.push(unsupportedLine(unsupported));
  }
  if (tooLarge.length > 0) {
    const limitMb = Math.round(MAX_IMPORTED_MEDIA_BYTES / BYTES_PER_MB);
    lines.push(`Over the ${limitMb} MB limit: ${tooLarge.join(", ")}`);
  }
  if (textTooLarge.length > 0) {
    const limitKb = Math.round(MAX_IMPORTED_TEXT_BYTES / BYTES_PER_KB);
    lines.push(
      `Over the ${limitKb} KB text file limit: ${textTooLarge.join(", ")}`
    );
  }
  if (directories.length > 0) {
    lines.push(`Folders can't be imported: ${directories.join(", ")}`);
  }

  return lines.join(". ");
}
