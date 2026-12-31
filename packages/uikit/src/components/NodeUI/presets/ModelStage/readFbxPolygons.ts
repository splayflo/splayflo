import { unzlibSync } from "three/addons/libs/fflate.module.js";

const MAGIC = "Kaydara FBX Binary  ";
const HEADER_BYTES = 27;
/** Nodes nest this deep in a real file at most a handful of levels; deeper is junk. */
const MAX_DEPTH = 32;

/** One FBX Geometry's own points and polygons, as the file stores them. */
export type FbxPolygons = {
  /** x, y, z per point. */
  vertices: Float64Array;
  /** Point indices, corner by corner; a polygon's last is stored as −(index + 1). */
  indices: Int32Array;
};

/**
 * The points and polygons of each Geometry in a binary FBX, in file order
 * (its Vertices and PolygonVertexIndex). three's FBX loader cuts every
 * polygon into triangles, so this is what is left of a Tripo model's quads.
 * An ASCII FBX, or one that cannot be read, answers none.
 */
export function readFbxPolygons(bytes: ArrayBuffer): FbxPolygons[] {
  try {
    return readBinary(new DataView(bytes));
  } catch {
    return [];
  }
}

function readBinary(view: DataView): FbxPolygons[] {
  if (view.byteLength < HEADER_BYTES) {
    return [];
  }
  let magic = "";
  for (let index = 0; index < MAGIC.length; index += 1) {
    magic += String.fromCharCode(view.getUint8(index));
  }
  if (magic !== MAGIC) {
    return [];
  }
  const wide = view.getUint32(23, true) >= 7500;
  const found: FbxPolygons[] = [];
  // Each Geometry's two arrays, gathered as its children are read.
  let geometry: { vertices?: Float64Array; indices?: Int32Array } | null = null;

  // Reads the node at `offset`; answers where the next one starts, or null at
  // the empty record that closes a list.
  const node = (offset: number, parent: string, depth: number) => {
    if (depth > MAX_DEPTH) {
      throw new Error("FBX nodes nest too deep");
    }
    const word = (at: number) =>
      wide ? Number(view.getBigUint64(at, true)) : view.getUint32(at, true);
    const step = wide ? 8 : 4;
    const end = word(offset);
    const count = word(offset + step);
    const propertyBytes = word(offset + step * 2);
    let at = offset + step * 3;
    const nameLength = view.getUint8(at);
    at += 1;
    let name = "";
    for (let index = 0; index < nameLength; index += 1) {
      name += String.fromCharCode(view.getUint8(at + index));
    }
    at += nameLength;
    if (end === 0) {
      return null;
    }
    if (end > view.byteLength || end <= offset) {
      throw new Error("An FBX node runs past the file");
    }
    const properties = at;
    if (parent === "Geometry" && geometry !== null && count > 0) {
      if (name === "Vertices") {
        geometry.vertices = Float64Array.from(readArray(view, properties));
      } else if (name === "PolygonVertexIndex") {
        geometry.indices = Int32Array.from(readArray(view, properties));
      }
    }
    const outer = geometry;
    if (name === "Geometry") {
      geometry = {};
    }
    let child = properties + propertyBytes;
    const closing = wide ? 25 : 13;
    while (child < end - closing) {
      const next = node(child, name, depth + 1);
      if (next === null) {
        break;
      }
      child = next;
    }
    if (name === "Geometry") {
      if (geometry?.vertices && geometry.indices) {
        found.push({ vertices: geometry.vertices, indices: geometry.indices });
      }
      geometry = outer;
    }
    return end;
  };

  let offset = HEADER_BYTES;
  while (offset < view.byteLength) {
    const next = node(offset, "", 0);
    if (next === null) {
      break;
    }
    offset = next;
  }
  return found;
}

const ARRAY_READERS = {
  d: {
    bytes: 8,
    read: (values: DataView, at: number) => values.getFloat64(at, true),
  },
  f: {
    bytes: 4,
    read: (values: DataView, at: number) => values.getFloat32(at, true),
  },
  i: {
    bytes: 4,
    read: (values: DataView, at: number) => values.getInt32(at, true),
  },
  l: {
    bytes: 8,
    read: (values: DataView, at: number) =>
      Number(values.getBigInt64(at, true)),
  },
} satisfies Record<
  string,
  { bytes: number; read: (values: DataView, at: number) => number }
>;

const isArrayType = (type: string): type is keyof typeof ARRAY_READERS =>
  Object.hasOwn(ARRAY_READERS, type);

/** The first property of a node, read as an array of numbers (plain or compressed). */
function readArray(view: DataView, at: number): number[] {
  const type = String.fromCharCode(view.getUint8(at));
  if (!isArrayType(type)) {
    throw new Error(`An FBX array of type ${type} is not read here`);
  }
  const reader = ARRAY_READERS[type];
  const length = view.getUint32(at + 1, true);
  const encoding = view.getUint32(at + 5, true);
  const stored = view.getUint32(at + 9, true);
  const start = view.byteOffset + at + 13;
  const raw = new Uint8Array(view.buffer.slice(start, start + stored));
  const data = encoding === 1 ? unzlibSync(raw) : raw;
  if (data.byteLength < length * reader.bytes) {
    throw new Error("An FBX array is shorter than it says");
  }
  const values = new DataView(
    data.buffer,
    data.byteOffset,
    length * reader.bytes
  );
  const out: number[] = new Array(length);
  for (let index = 0; index < length; index += 1) {
    out[index] = reader.read(values, index * reader.bytes);
  }
  return out;
}
