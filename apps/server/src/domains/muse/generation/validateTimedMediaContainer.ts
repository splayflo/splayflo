/** WAVE's declared RIFF extent and each contained chunk must fit the file. */
export function hasCompleteWave(
  bytes: Uint8Array,
  requireAudioFrames = false
): boolean {
  if (bytes.length < 12) {
    return false;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = view.getUint32(4, true) + 8;
  if (end < 12 || end > bytes.length) {
    return false;
  }
  let blockAlign: number | undefined;
  let dataSize: number | undefined;
  for (let offset = 12; offset < end; ) {
    if (offset + 8 > end) {
      return false;
    }
    const chunk = view.getUint32(offset);
    const size = view.getUint32(offset + 4, true);
    const dataAt = offset + 8;
    offset = dataAt + size + (size % 2);
    if (offset > end) {
      return false;
    }
    if (requireAudioFrames && chunk === 0x66_6d_74_20) {
      if (blockAlign !== undefined) {
        return false;
      }
      blockAlign = waveBlockAlign(view, dataAt, size);
      if (blockAlign === undefined) {
        return false;
      }
    } else if (requireAudioFrames && chunk === 0x64_61_74_61) {
      if (dataSize !== undefined) {
        return false;
      }
      dataSize = size;
    }
  }
  return (
    !requireAudioFrames ||
    (blockAlign !== undefined &&
      dataSize !== undefined &&
      dataSize > 0 &&
      dataSize % blockAlign === 0)
  );
}

function waveBlockAlign(view: DataView, start: number, size: number) {
  if (size < 14 || size === 15) {
    return undefined;
  }
  let format = view.getUint16(start, true);
  const channels = view.getUint16(start + 2, true);
  const sampleRate = view.getUint32(start + 4, true);
  const bytesPerSecond = view.getUint32(start + 8, true);
  const blockAlign = view.getUint16(start + 12, true);
  const bits = size === 14 ? 8 : view.getUint16(start + 14, true);
  if (format === 0xff_fe) {
    if (size < 40) {
      return undefined;
    }
    const extensionSize = view.getUint16(start + 16, true);
    const validBits = view.getUint16(start + 18, true);
    if (
      extensionSize < 22 ||
      extensionSize > size - 18 ||
      validBits > bits ||
      view.getUint16(start + 26) !== 0 ||
      view.getUint32(start + 28) !== 0x00_00_10_00 ||
      view.getUint32(start + 32) !== 0x80_00_00_aa ||
      view.getUint32(start + 36) !== 0x00_38_9b_71
    ) {
      return undefined;
    }
    format = view.getUint16(start + 24, true);
  }
  const validFormat =
    (format === 1 && [8, 16, 24, 32].includes(bits)) ||
    (format === 3 && [32, 64].includes(bits)) ||
    ((format === 6 || format === 7) && bits === 8);
  if (
    !validFormat ||
    channels < 1 ||
    channels > 32 ||
    sampleRate < 1000 ||
    sampleRate > 768_000 ||
    blockAlign !== (channels * bits) / 8 ||
    bytesPerSecond !== sampleRate * blockAlign
  ) {
    return undefined;
  }
  return blockAlign;
}

/** Validate known-size WebM element envelopes, including the Segment even when cues are not needed. */
export function hasCompleteWebm(bytes: Uint8Array): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let offset = 0; offset < bytes.length; ) {
    const idWidth = Math.clz32(bytes[offset] ?? 0) - 23;
    const sizeAt = offset + idWidth;
    const firstSizeByte = bytes[sizeAt] ?? 0;
    const sizeWidth = Math.clz32(firstSizeByte) - 23;
    const dataAt = sizeAt + sizeWidth;
    if (idWidth > 4 || sizeWidth > 8 || dataAt > bytes.length) {
      return false;
    }
    const segment = idWidth === 4 && view.getUint32(offset) === 0x18_53_80_67;
    const marker = 2 ** (8 - sizeWidth);
    let size = firstSizeByte - marker;
    let unknown = size === marker - 1;
    for (let i = sizeAt + 1; i < dataAt; i++) {
      const byte = view.getUint8(i);
      size = size * 256 + byte;
      unknown &&= byte === 255;
    }
    // File-backed recordings may have a Segment with no declared length.
    if (unknown) {
      return segment;
    }
    offset = dataAt + size;
    if (offset > bytes.length) {
      return false;
    }
  }
  return true;
}

function skipLeadingMp3Tags(view: DataView): number | undefined {
  let offset = 0;
  // Skip leading ID3v2 tags with syncsafe sizes.
  while (
    offset + 3 <= view.byteLength &&
    view.getUint16(offset) === 0x49_44 &&
    view.getUint8(offset + 2) === 0x33
  ) {
    if (offset + 10 > view.byteLength) {
      return undefined;
    }
    const footer =
      view.getUint8(offset + 3) === 4 &&
      Math.floor(view.getUint8(offset + 5) / 16) % 2 === 1;
    let size = 0;
    for (let index = offset + 6; index < offset + 10; index++) {
      const byte = view.getUint8(index);
      if (byte > 127) {
        return undefined;
      }
      size = size * 128 + byte;
    }
    offset += 10 + size + (footer ? 10 : 0);
  }
  return offset;
}

/**
 * A Xing/Info frame may declare the MPEG stream's byte length. Some demuxers
 * silently skip a truncated last frame, so honor that extent when present.
 */
export function hasCompleteMp3(
  bytes: Uint8Array,
  requireAudioFrames = false
): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const offset = skipLeadingMp3Tags(view);
  if (
    offset === undefined ||
    offset + 4 > bytes.length ||
    (requireAudioFrames && !hasMp3FrameSequence(view, offset))
  ) {
    return false;
  }
  const versionOne = Math.floor(view.getUint8(offset + 1) / 8) % 4 === 3;
  const mono = view.getUint8(offset + 3) >= 192;
  const sideInfoBytes = versionOne ? (mono ? 17 : 32) : mono ? 9 : 17;
  const xing = offset + 4 + sideInfoBytes;
  if (xing + 8 > bytes.length) {
    return true;
  }
  const marker = view.getUint32(xing);
  const flags = view.getUint32(xing + 4);
  if (
    (marker !== 0x58_69_6e_67 && marker !== 0x49_6e_66_6f) ||
    Math.floor(flags / 2) % 2 === 0
  ) {
    return true;
  }
  const extentAt = xing + 8 + (flags % 2 === 1 ? 4 : 0);
  return (
    extentAt + 4 <= bytes.length &&
    view.getUint32(extentAt) <= bytes.length - offset
  );
}

const MPEG1_LAYER3_KBPS = [
  0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320,
];
const MPEG2_LAYER3_KBPS = [
  0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160,
];
const MPEG1_SAMPLE_RATES = [44_100, 48_000, 32_000];

function bitsAt(value: number, start: number, length: number): number {
  return Math.floor(value / 2 ** start) % 2 ** length;
}

function readMp3Header(view: DataView, offset: number) {
  const header = view.getUint32(offset);
  const version = bitsAt(header, 19, 2);
  const bitrateIndex = bitsAt(header, 12, 4);
  const frequencyIndex = bitsAt(header, 10, 2);
  const baseRate = MPEG1_SAMPLE_RATES[frequencyIndex];
  const mpegOne = version === 3;
  const rateTable = mpegOne ? MPEG1_LAYER3_KBPS : MPEG2_LAYER3_KBPS;
  const kbps = rateTable[bitrateIndex];
  if (
    bitsAt(header, 21, 11) !== 0x7_ff ||
    version === 1 ||
    bitsAt(header, 17, 2) !== 1 ||
    bitsAt(header, 0, 2) === 2 ||
    !kbps ||
    !baseRate
  ) {
    return undefined;
  }
  const channels = bitsAt(header, 6, 2) === 3 ? 1 : 2;
  const rate = baseRate / (version === 0 ? 4 : version === 2 ? 2 : 1);
  const size =
    Math.floor(((mpegOne ? 144_000 : 72_000) * kbps) / rate) +
    bitsAt(header, 9, 1);
  const sideAt = offset + (bitsAt(header, 16, 1) === 0 ? 6 : 4);
  const sideSize = mpegOne
    ? channels === 1
      ? 17
      : 32
    : channels === 1
      ? 9
      : 17;
  return { channels, mpegOne, rate, size, sideAt, sideSize, version };
}

function mp3FrameEnd(view: DataView) {
  let end = view.byteLength;
  // ID3v1 and its optional extended tag live after the MPEG frames.
  if (end >= 128 && bitsAt(view.getUint32(end - 128), 8, 24) === 0x54_41_47) {
    end -= 128;
    if (end >= 227 && view.getUint32(end - 227) === 0x54_41_47_2b) {
      end -= 227;
    }
  }
  // APEv2's length includes the footer. Its optional header precedes that extent.
  if (
    end >= 32 &&
    view.getUint32(end - 32) === 0x41_50_45_54 &&
    view.getUint32(end - 28) === 0x41_47_45_58 &&
    view.getUint32(end - 24, true) === 2000
  ) {
    const size = view.getUint32(end - 20, true);
    const hasHeader = bitsAt(view.getUint32(end - 12, true), 31, 1) === 1;
    if (size < 32 || size + (hasHeader ? 32 : 0) > end) {
      return -1;
    }
    end -= size + (hasHeader ? 32 : 0);
  }
  return end;
}

/** Mediabunny can recover by scanning past damaged bytes. A retained take
 * requires complete Layer III frames with a compatible header at every boundary. */
function hasMp3FrameSequence(view: DataView, start: number): boolean {
  const end = mp3FrameEnd(view);
  let first: ReturnType<typeof readMp3Header>;
  let priorPayload = 0;
  for (let offset = start; offset < end; ) {
    if (offset + 4 > end) {
      return false;
    }
    const header = readMp3Header(view, offset);
    if (!header) {
      return false;
    }
    first ??= header;
    const { channels, mpegOne, rate, size, sideAt, sideSize, version } = header;
    const frameEnd = offset + size;
    const mainBytes = frameEnd - (sideAt + sideSize);
    if (
      frameEnd > end ||
      mainBytes <= 0 ||
      first.channels !== channels ||
      first.rate !== rate ||
      first.version !== version
    ) {
      return false;
    }
    const readBits = (at: number, length: number) => {
      const startByte = sideAt + Math.floor(at / 8);
      const byteOffset = at % 8;
      let word = view.getUint8(startByte);
      for (let limit = 8; limit < byteOffset + length; limit += 8) {
        word = word * 256 + view.getUint8(startByte + limit / 8);
      }
      const wordBits = Math.ceil((byteOffset + length) / 8) * 8;
      return bitsAt(word, wordBits - byteOffset - length, length);
    };
    const reservoir = readBits(0, mpegOne ? 9 : 8);
    const firstGranule = mpegOne
      ? 9 + (channels === 1 ? 5 : 3) + channels * 4
      : 8 + channels;
    let mainBits = 0;
    for (let part = 0; part < (mpegOne ? 2 : 1) * channels; part++) {
      const at = firstGranule + part * (mpegOne ? 59 : 63);
      const windowFlag = at + (mpegOne ? 33 : 38);
      if (
        readBits(at + 12, 9) > 288 ||
        (readBits(windowFlag, 1) === 1 && readBits(windowFlag + 1, 2) === 0)
      ) {
        return false;
      }
      mainBits += readBits(at, 12);
    }
    if (reservoir > priorPayload || mainBits > (reservoir + mainBytes) * 8) {
      return false;
    }
    priorPayload += mainBytes;
    offset = frameEnd;
  }
  return first !== undefined;
}
