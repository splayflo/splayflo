import {
  type GenerationChild,
  type GenerationDiagnostic,
  MAX_REQUEST_BODY_BYTES,
  MAX_STORED_MEDIA_BYTES,
} from "@splayflo/wire";
import { inspectSubmissionFiles } from "@/core/llm/contracts/inspectSubmissionFiles";
import type { CheckedImage, CheckedVideo } from "@/core/llm/contracts/types";
import { MEDIA_SNIFF_BYTES } from "@/domains/muse/constants";
import { hashFile } from "@/domains/muse/media/hashFile";
import { isMediaHash } from "@/domains/muse/media/isMediaHash";
import { isUnavailableMediaFile } from "@/domains/muse/media/isUnavailableMediaFile";
import type {
  GenerationMediaStore,
  MediaStore,
  StoredMediaFile,
} from "@/domains/muse/media/types";
import { sniffMediaMime } from "@/utils/sniffMediaMime";
import type { GenerationAssetPin } from "./types";

type InputRequest = Pick<
  GenerationChild,
  "submission" | "assets" | "originals" | "requirements"
>;

type Missing = { ok: false; reason: "asset_unavailable" };
type Refusal =
  | Missing
  | {
      ok: false;
      reason:
        | "invalid_request"
        | "payload_too_large"
        | "unsupported_media_type";
      diagnostic?: GenerationDiagnostic;
    };
export type CheckedGenerationInputs = {
  ok: true;
  files: ReadonlyMap<number, CheckedImage>;
  videos: ReadonlyMap<number, CheckedVideo>;
  pins: readonly GenerationAssetPin[];
};

const missing: Missing = { ok: false, reason: "asset_unavailable" };

async function readOwnedFiles(
  media: MediaStore,
  personId: string,
  hashes: readonly string[]
): Promise<Map<string, StoredMediaFile> | null> {
  if (hashes.some((hash) => !isMediaHash(hash))) {
    return null;
  }
  const holders = await media.holders(hashes);
  const files = new Map<string, StoredMediaFile>();
  for (const hash of hashes) {
    if (!holders.get(hash)?.includes(personId)) {
      return null;
    }
    const file = await media.open(hash);
    if (!file || file.byteLength > MAX_STORED_MEDIA_BYTES) {
      return null;
    }
    files.set(hash, file);
  }
  return files;
}

/** Build the existing indexed upload surface from owner-held files. The
 * manifest retains its ordered uses, including several uses of one index. */
export async function readGenerationInputs(
  media: MediaStore,
  personId: string,
  child: InputRequest,
  segmentImage = false
): Promise<CheckedGenerationInputs | Refusal> {
  try {
    return await inspectRetainedInputs(media, personId, child, segmentImage);
  } catch (cause) {
    if (isUnavailableMediaFile(cause)) {
      return missing;
    }
    throw cause;
  }
}

async function inspectRetainedInputs(
  media: MediaStore,
  personId: string,
  child: InputRequest,
  segmentImage = false
): Promise<CheckedGenerationInputs | Refusal> {
  const inputHashes = Object.values(child.assets);
  const retained = await readOwnedFiles(media, personId, [
    ...new Set([...inputHashes, ...child.originals]),
  ]);
  if (retained === null) {
    return missing;
  }
  const uploads: Blob[] = [];
  let bytes = new TextEncoder().encode(
    JSON.stringify(child.submission)
  ).byteLength;
  if (bytes > MAX_REQUEST_BODY_BYTES) {
    return { ok: false, reason: "payload_too_large" };
  }
  for (let index = 0; index < inputHashes.length; index += 1) {
    const hash = child.assets[String(index)];
    const file = retained.get(hash);
    if (!file) {
      return { ok: false, reason: "invalid_request" };
    }
    bytes += file.byteLength;
    if (bytes > MAX_REQUEST_BODY_BYTES) {
      return { ok: false, reason: "payload_too_large" };
    }
    uploads.push(Bun.file(file.path));
  }
  const inspected = await inspectSubmissionFiles(child.submission, uploads, {
    segmentImage,
  });
  if (!inspected.ok) {
    return inspected;
  }
  for (const [index, file] of [...inspected.files, ...inspected.videos]) {
    if (file.sha256 !== `sha256:${child.assets[String(index)]}`) {
      return missing;
    }
  }
  const replace = child.submission.inputs.some(
    (input) => input.inputKey === "replace:0"
  );
  const cleanReplace = replace ? child.originals[0] : undefined;
  if (replace && cleanReplace === undefined) {
    return { ok: false, reason: "invalid_request" };
  }
  for (const hash of new Set(child.originals)) {
    const file = retained.get(hash);
    if (
      !file ||
      (!inputHashes.includes(hash) && (await hashFile(file.path)) !== hash)
    ) {
      return missing;
    }
    if (
      hash === cleanReplace &&
      sniffMediaMime(
        await Bun.file(file.path).slice(0, MEDIA_SNIFF_BYTES).bytes()
      ) !== child.requirements.outputMime
    ) {
      return { ok: false, reason: "unsupported_media_type" };
    }
  }
  return {
    ...inspected,
    pins: [
      ...[...new Set(inputHashes)].map(
        (hash) => ({ hash, role: "input" }) satisfies GenerationAssetPin
      ),
      ...[...new Set(child.originals)].map(
        (hash) => ({ hash, role: "original" }) satisfies GenerationAssetPin
      ),
    ],
  };
}

/** Recheck owner-held bytes and hold all hashes through the caller's commit. */
export function withGenerationInputPins<T>(
  media: GenerationMediaStore,
  personId: string,
  pins: readonly GenerationAssetPin[],
  commit: (files: ReadonlyMap<string, StoredMediaFile>) => T,
  ..._syncOnly: Extract<T, PromiseLike<unknown>> extends never ? [] : [never]
): Promise<{ ok: true; value: T } | Missing> {
  const hashes = [...new Set(pins.map(({ hash }) => hash))].sort();
  return media.withHashLocks(hashes, async () => {
    let retained: Map<string, StoredMediaFile> | null;
    try {
      retained = await readOwnedFiles(media, personId, hashes);
      if (retained === null) {
        return missing;
      }
      for (const [hash, file] of retained) {
        if ((await hashFile(file.path)) !== hash) {
          return missing;
        }
      }
    } catch (cause) {
      if (isUnavailableMediaFile(cause)) {
        return missing;
      }
      throw cause;
    }
    return { ok: true, value: commit(retained) };
  });
}
