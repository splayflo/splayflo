import type { TrimMediaKind, TrimRange } from "@splayflo/uikit";

export async function renderTrim(
  blob: Blob,
  kind: TrimMediaKind,
  [from, to]: TrimRange,
  signal: AbortSignal
) {
  signal.throwIfAborted();
  const {
    ALL_FORMATS,
    BlobSource,
    BufferTarget,
    Conversion,
    Input,
    Mp4OutputFormat,
    Output,
    QUALITY_HIGH,
    WavOutputFormat,
  } = await import("mediabunny");
  signal.throwIfAborted();
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(blob),
  });
  try {
    const picture =
      kind === "video" ? await input.getPrimaryVideoTrack() : null;
    const sound = await input.getPrimaryAudioTrack();
    const primary = kind === "video" ? picture : sound;
    if (!primary) {
      throw new Error(`The source has no readable ${kind} track.`);
    }
    const target = new BufferTarget();
    const output = new Output({
      format:
        kind === "video"
          ? new Mp4OutputFormat({ fastStart: "in-memory" })
          : new WavOutputFormat(),
      target,
    });
    const conversion = await Conversion.init({
      input,
      output,
      tracks: "primary",
      copy: false,
      trim: { start: from, end: to },
      video:
        kind === "video"
          ? { codec: "avc", quality: QUALITY_HIGH }
          : { discard: true },
      audio: { codec: "pcm-s16" },
      showWarnings: false,
    });
    signal.throwIfAborted();
    if (
      !(conversion.isValid && conversion.utilizedTracks.includes(primary)) ||
      (sound && !conversion.utilizedTracks.includes(sound))
    ) {
      throw new Error(
        `This browser could not render all of the source's ${kind === "video" ? "video and audio tracks" : "audio"}.`
      );
    }
    const cancel = () => conversion.cancel().catch(() => undefined);
    signal.addEventListener("abort", cancel, { once: true });
    try {
      await conversion.execute();
    } finally {
      signal.removeEventListener("abort", cancel);
    }
    signal.throwIfAborted();
    if (!target.buffer?.byteLength) {
      throw new Error("The selected range contains no playable media.");
    }
    const result = new Blob([target.buffer], {
      type: kind === "video" ? "video/mp4" : "audio/wav",
    });
    const encoded = new Input({
      formats: ALL_FORMATS,
      source: new BlobSource(result),
    });
    try {
      const renderedPicture =
        kind === "video" ? await encoded.getPrimaryVideoTrack() : null;
      const renderedSound = await encoded.getPrimaryAudioTrack();
      const renderedPrimary =
        kind === "video" ? renderedPicture : renderedSound;
      if (!(renderedPrimary && (await renderedPrimary.computeDuration()) > 0)) {
        throw new Error("The selected range contains no playable media.");
      }
      const durationMs = Math.round((await encoded.computeDuration()) * 1000);
      const width = await renderedPicture?.getDisplayWidth();
      const height = await renderedPicture?.getDisplayHeight();
      signal.throwIfAborted();
      return { blob: result, durationMs, width, height };
    } finally {
      encoded.dispose();
    }
  } finally {
    input.dispose();
  }
}
