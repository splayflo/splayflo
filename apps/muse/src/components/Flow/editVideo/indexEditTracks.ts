import {
  EncodedPacketSink,
  type InputVideoTrack,
  VideoSampleSink,
} from "mediabunny";

export type EditTrack = {
  width?: number;
  height?: number;
  sink: Pick<VideoSampleSink, "samplesAtTimestamps">;
  timestamps: number[];
  /** Presentation boundaries including the end of the last picture. */
  boundaries: number[];
};

/** Index presentation order, including B-frames and source offsets. Seek
 * inside a frame so conversion to WebCodecs microseconds cannot pick its neighbor. */
export async function indexEditTracks(
  tracks: readonly { track: InputVideoTrack }[],
  signal: AbortSignal
): Promise<EditTrack[]> {
  const indexed: EditTrack[] = [];
  for (const { track } of tracks) {
    const packets = new EncodedPacketSink(track);
    const pictures: { start: number; duration: number }[] = [];
    for await (const packet of packets.packets(undefined, undefined, {
      metadataOnly: true,
    })) {
      signal.throwIfAborted();
      pictures.push({ start: packet.timestamp, duration: packet.duration });
    }
    pictures.sort((a, b) => a.start - b.start);
    const timestamps = pictures.map(
      (pic, i) =>
        pic.start +
        ((pictures[i + 1]?.start ?? pic.start + pic.duration) - pic.start) / 2
    );
    const boundaries = pictures.map((picture) => picture.start);
    const last = pictures.at(-1);
    if (last) {
      boundaries.push(last.start + last.duration);
    }
    indexed.push({
      sink: new VideoSampleSink(track),
      timestamps,
      boundaries,
      width: track.displayWidth,
      height: track.displayHeight,
    });
  }
  return indexed;
}
