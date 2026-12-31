import { findMp4Box } from "./findMp4Box";

/** ISO BMFF movie duration, in movie timescale ticks. Fragmented movies use mehd. */
export function readMp4DurationMs(bytes: Uint8Array): number | undefined {
  const movie = findMp4Box(bytes, "moov");
  const header = movie && findMp4Box(movie, "mvhd");
  if (!(movie && header) || (header[0] !== 0 && header[0] !== 1)) {
    return undefined;
  }
  const timescaleOffset = header[0] === 1 ? 20 : 12;
  if (header.length < timescaleOffset + 4) {
    return undefined;
  }
  const timescale = new DataView(
    header.buffer,
    header.byteOffset,
    header.byteLength
  ).getUint32(timescaleOffset);
  const extensions = findMp4Box(movie, "mvex");
  const durationBox = extensions ? findMp4Box(extensions, "mehd") : header;
  if (
    !durationBox ||
    (durationBox[0] !== 0 && durationBox[0] !== 1) ||
    timescale === 0
  ) {
    return undefined;
  }
  const offset = extensions ? 4 : timescaleOffset + 4;
  const wide = durationBox[0] === 1;
  if (durationBox.length < offset + (wide ? 8 : 4)) {
    return undefined;
  }
  const view = new DataView(
    durationBox.buffer,
    durationBox.byteOffset,
    durationBox.byteLength
  );
  const ticks = wide
    ? view.getBigUint64(offset)
    : BigInt(view.getUint32(offset));
  if (ticks === 0n || ticks === (wide ? 0xffffffffffffffffn : 0xffffffffn)) {
    return undefined;
  }
  return (Number(ticks) * 1000) / timescale;
}
