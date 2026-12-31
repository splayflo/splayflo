import { ALL_FORMATS, BlobSource, Input } from "mediabunny";

/** A video's average frame rate, read from its packets; null when unreadable. */
export async function readVideoFrameRate(blob: Blob): Promise<number | null> {
  const input = new Input({
    source: new BlobSource(blob),
    formats: ALL_FORMATS,
  });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (track === null) {
      return null;
    }
    const stats = await track.computePacketStats();
    return Number.isFinite(stats.averagePacketRate)
      ? stats.averagePacketRate
      : null;
  } catch {
    return null;
  } finally {
    input.dispose();
  }
}
