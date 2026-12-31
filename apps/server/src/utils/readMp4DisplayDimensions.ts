import { findMp4Box } from "./findMp4Box";

/** Presentation size from a video track's ISO BMFF tkhd, including its rotation. */
export function readMp4DisplayDimensions(
  bytes: Uint8Array
): { width: number; height: number } | undefined {
  const movie = findMp4Box(bytes, "moov");
  if (!movie) {
    return undefined;
  }
  const videoTrack = (track: Uint8Array) => {
    const media = findMp4Box(track, "mdia");
    const handler = media && findMp4Box(media, "hdlr");
    return (
      handler !== undefined &&
      String.fromCharCode(...handler.subarray(8, 12)) === "vide"
    );
  };
  const enabled = findMp4Box(movie, "trak", (track) => {
    const header = findMp4Box(track, "tkhd");
    // biome-ignore lint/suspicious/noBitwiseOperators: Bit zero of the track flags marks an enabled track.
    return Boolean(header && header[3] & 1 && videoTrack(track));
  });
  const track = enabled ?? findMp4Box(movie, "trak", videoTrack);
  const header = track && findMp4Box(track, "tkhd");
  if (!header || (header[0] !== 0 && header[0] !== 1)) {
    return undefined;
  }
  const matrix = header[0] === 1 ? 52 : 40;
  if (header.byteLength < matrix + 44) {
    return undefined;
  }
  const view = new DataView(
    header.buffer,
    header.byteOffset,
    header.byteLength
  );
  const fixed = 65_536;
  const width = view.getUint32(matrix + 36) / fixed;
  const height = view.getUint32(matrix + 40) / fixed;
  if (width === 0 || height === 0) {
    return undefined;
  }
  const displayWidth = Math.round(
    (width * Math.abs(view.getInt32(matrix)) +
      height * Math.abs(view.getInt32(matrix + 12))) /
      fixed
  );
  const displayHeight = Math.round(
    (width * Math.abs(view.getInt32(matrix + 4)) +
      height * Math.abs(view.getInt32(matrix + 16))) /
      fixed
  );
  return displayWidth > 0 && displayHeight > 0
    ? { width: displayWidth, height: displayHeight }
    : undefined;
}
