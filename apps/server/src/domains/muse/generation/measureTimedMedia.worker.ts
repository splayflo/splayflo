import {
  BlobSource,
  EncodedPacketSink,
  Input,
  type InputTrack,
  MP3,
  MP4,
  WAVE,
  WEBM,
} from "mediabunny";
import { MEDIA_SNIFF_BYTES } from "@/domains/muse/constants";
import { isCompleteMp4 } from "@/utils/isCompleteMp4";
import { sniffMediaMime } from "@/utils/sniffMediaMime";
import type {
  MeasuredTimedMedia,
  TimedMediaRequest,
} from "./measureTimedMedia";
import {
  type GenerationMediaMeasurementFailure,
  INVALID_GENERATION_MEDIA,
  readGenerationMediaBytes,
  UNREADABLE_GENERATION_MEDIA,
} from "./readGenerationMediaBytes";
import {
  hasCompleteMp3,
  hasCompleteWave,
  hasCompleteWebm,
} from "./validateTimedMediaContainer";

declare const self: Worker;

// Fetch encoded bytes at the tail. A sample table alone can cite missing data.
async function hasLastPacket(track: InputTrack): Promise<boolean> {
  const tail = await new EncodedPacketSink(track).getPacket(
    Number.POSITIVE_INFINITY
  );
  return tail !== null && tail.byteLength > 0;
}

async function measure({
  kind,
  file,
  name,
  expectedHash,
  outputMime,
  requireAudioFrames,
}: TimedMediaRequest): Promise<
  { ok: true; media: MeasuredTimedMedia } | GenerationMediaMeasurementFailure
> {
  const snapshot = await readGenerationMediaBytes(file);
  if (!snapshot.ok) {
    return snapshot;
  }
  const { bytes } = snapshot;
  const assetId = new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
  if (expectedHash !== undefined && expectedHash !== assetId) {
    return UNREADABLE_GENERATION_MEDIA;
  }
  const mime = sniffMediaMime(bytes.subarray(0, MEDIA_SNIFF_BYTES));
  if (outputMime !== undefined && outputMime !== mime) {
    return INVALID_GENERATION_MEDIA;
  }
  const isVideo =
    kind === "video" && (mime === "video/mp4" || mime === "video/webm");
  const isAudio =
    kind === "audio" && (mime === "audio/wav" || mime === "audio/mpeg");
  if (!(isVideo || isAudio)) {
    return INVALID_GENERATION_MEDIA;
  }
  const formats = {
    "video/mp4": { format: MP4, validate: isCompleteMp4 },
    "video/webm": { format: WEBM, validate: hasCompleteWebm },
    "audio/wav": { format: WAVE, validate: hasCompleteWave },
    "audio/mpeg": { format: MP3, validate: hasCompleteMp3 },
  };
  const { format, validate } = formats[mime];
  if (!validate(bytes, requireAudioFrames)) {
    return INVALID_GENERATION_MEDIA;
  }
  const input = new Input({
    formats: [format],
    // A Blob snapshots the exact bytes hashed above, even if the file changes.
    source: new BlobSource(new Blob([bytes])),
  });
  try {
    const primary = isVideo
      ? await input.getPrimaryVideoTrack()
      : await input.getPrimaryAudioTrack();
    if (primary === null || !(await hasLastPacket(primary))) {
      return INVALID_GENERATION_MEDIA;
    }
    const durationMs = (await input.computeDuration()) * 1000;
    if (!(Number.isFinite(durationMs) && durationMs > 0)) {
      return INVALID_GENERATION_MEDIA;
    }
    const facts = { assetId, size: bytes.length, name, durationMs };
    if (isAudio) {
      return { ok: true, media: { ...facts, kind, mime } };
    }
    if (!(isVideo && primary.isVideoTrack())) {
      return INVALID_GENERATION_MEDIA;
    }
    const width = await primary.getDisplayWidth();
    const height = await primary.getDisplayHeight();
    if (
      !(
        Number.isSafeInteger(width) &&
        width > 0 &&
        Number.isSafeInteger(height) &&
        height > 0
      )
    ) {
      return INVALID_GENERATION_MEDIA;
    }
    return { ok: true, media: { ...facts, kind, mime, width, height } };
  } catch {
    return INVALID_GENERATION_MEDIA;
  } finally {
    input.dispose();
  }
}

self.addEventListener(
  "message",
  async ({ data }: MessageEvent<TimedMediaRequest>) => {
    try {
      self.postMessage(await measure(data));
    } catch {
      self.postMessage(UNREADABLE_GENERATION_MEDIA);
    }
  },
  { once: true }
);
