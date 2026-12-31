const CAMERA_PATTERNS = [
  /^img[\W_]*\d+$/i,
  /^dsc[\W_]*\d+$/i,
  /^pxl[\W_]*\d+/i,
  /^rec[\W_]*\d+$/i,
  /^photo[\W_]*\d*$/i,
  /^screenshot\b/i,
  // What a pasted image arrives as: the browser's clipboard name, or
  // storeMediaFile's fallback for a file with no name at all.
  /^image$/i,
  /^pasted-[a-z]+$/i,
  // Old generated names, `<operation>-<epoch ms>.<ext>`. Files with these
  // names stay on disk. A trailing run this long is a timestamp, never
  // something a person typed - a year survives.
  /[\W_]\d{10,}$/,
  // generatedMediaName's `<model>_<operation>_<date>_<time>_v<N>[_mock]`,
  // optionally followed by the browser's re-download duplicate suffix
  // (` (1)`, ` (2)`, ...).
  /_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}_v\d+(?:_mock)?(?: \(\d+\))?$/,
] satisfies readonly RegExp[];

/**
 * A dropped file a person named keeps that name: the stem exactly as typed,
 * extension dropped, nothing recased or cut. A prepared set such as
 * `roll-a-tower-well`, `roll-b-cockpit` keeps its order and its letters.
 *
 * When the name says nothing — a camera roll id, a bare date, a generated
 * name — this returns null and the caller falls through to a vision request.
 */
export function fileNameToNodeName(fileName: string): string | null {
  const withoutExtension = fileName.replace(/\.[^./\\]+$/, "");
  const stem = withoutExtension.trim();
  if (stem === "") {
    return null;
  }
  if (CAMERA_PATTERNS.some((pattern) => pattern.test(stem))) {
    return null;
  }
  const words = stem
    .split(/[-_.\s]+/)
    .filter((word) => word !== "")
    .join(" ");
  if (words.length < 3) {
    return null;
  }
  if (/^\d+$/.test(words.replace(/\s+/g, ""))) {
    return null;
  }
  return stem;
}
