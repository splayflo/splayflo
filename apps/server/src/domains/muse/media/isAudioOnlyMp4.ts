import { BlobSource, Input, MP4 } from "mediabunny";

export async function isAudioOnlyMp4(path: string): Promise<boolean> {
  const input = new Input({
    formats: [MP4],
    source: new BlobSource(Bun.file(path)),
  });
  try {
    const tracks = await input.getTracks();
    return (
      tracks.some((track) => track.isAudioTrack()) &&
      !tracks.some((track) => track.isVideoTrack())
    );
  } catch {
    // Keep the existing header classification when track metadata is unreadable.
    return false;
  } finally {
    input.dispose();
  }
}
