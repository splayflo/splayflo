export const PNG_SIGNATURE = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);

function buildCrcTable(): Uint32Array {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      // biome-ignore lint/suspicious/noBitwiseOperators: CRC32 is defined over bitwise operations.
      c = c & 1 ? 0xed_b8_83_20 ^ (c >>> 1) : c >>> 1;
    }
    // biome-ignore lint/suspicious/noBitwiseOperators: CRC32 is defined over bitwise operations.
    table[n] = c >>> 0;
  }
  return table;
}

const CRC_TABLE = buildCrcTable();

function crc32(bytes: Uint8Array): number {
  let c = 0xff_ff_ff_ff;
  for (const byte of bytes) {
    // biome-ignore lint/suspicious/noBitwiseOperators: CRC32 is defined over bitwise operations.
    c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  }
  // biome-ignore lint/suspicious/noBitwiseOperators: CRC32 is defined over bitwise operations.
  return (c ^ 0xff_ff_ff_ff) >>> 0;
}

export function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = new TextEncoder().encode(type);
  const body = new Uint8Array(typeBytes.length + data.length);
  body.set(typeBytes, 0);
  body.set(data, typeBytes.length);

  const out = new Uint8Array(body.length + 8);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(body, 4);
  view.setUint32(out.length - 4, crc32(body));
  return out;
}
