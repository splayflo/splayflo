import { MAX_STORED_MEDIA_BYTES } from "@splayflo/wire";
import { gltfIndex, gltfObject, type GltfObject } from "./meshGlbRanges";

const componentBytes = new Map([
  [5120, 1],
  [5121, 1],
  [5122, 2],
  [5123, 2],
  [5125, 4],
  [5126, 4],
]);
const componentCounts = new Map([
  ["SCALAR", 1],
  ["VEC2", 2],
  ["VEC3", 3],
  ["VEC4", 4],
  ["MAT2", 4],
  ["MAT3", 9],
  ["MAT4", 16],
]);

export type GlbRange = {
  buffer: number;
  offset: number;
  length: number;
  stride?: number;
};

type AccessorRange = GlbRange & { stride: number };
type SparseAccessor = {
  count: number;
  indexComponent: number;
  indices: AccessorRange;
  values: AccessorRange;
};

export type GlbAccessor = {
  count: number;
  component: number;
  type: string;
  width: number;
  packed: number;
  range?: AccessorRange;
  sparse?: SparseAccessor;
};

type RangeOf = (index: unknown) => GlbRange | undefined;
type ReadRange = (range: GlbRange) => Promise<Uint8Array>;

function accessorRange(
  range: GlbRange | undefined,
  offset: unknown,
  width: number,
  packed: number,
  count: number,
  allowStride: boolean
): AccessorRange | undefined {
  if (
    !range ||
    (!allowStride && range.stride !== undefined) ||
    !gltfIndex(offset) ||
    offset % width !== 0 ||
    (range.offset + offset) % width !== 0
  ) {
    return;
  }
  const stride = range.stride ?? packed;
  const length = (count - 1) * stride + packed;
  if (
    stride >= packed &&
    stride % width === 0 &&
    length <= range.length - offset
  ) {
    return { ...range, offset: range.offset + offset, length, stride };
  }
}

function sparseAccessor(
  value: unknown,
  count: number,
  width: number,
  packed: number,
  rangeOf: RangeOf
): SparseAccessor | undefined {
  const sparse = gltfObject(value);
  const indices = gltfObject(sparse?.indices);
  const values = gltfObject(sparse?.values);
  const indexComponent = indices?.componentType;
  if (
    !sparse ||
    !indices ||
    !values ||
    !gltfIndex(sparse.count) ||
    sparse.count === 0 ||
    sparse.count > count ||
    typeof indexComponent !== "number" ||
    ![5121, 5123, 5125].includes(indexComponent)
  ) {
    return;
  }
  const indexWidth = componentBytes.get(indexComponent);
  if (!indexWidth) {
    return;
  }
  const { byteOffset: indexOffset = 0 } = indices;
  const { byteOffset: valueOffset = 0 } = values;
  const indexRange = accessorRange(
    rangeOf(indices.bufferView),
    indexOffset,
    indexWidth,
    indexWidth,
    sparse.count,
    false
  );
  const valueRange = accessorRange(
    rangeOf(values.bufferView),
    valueOffset,
    width,
    packed,
    sparse.count,
    false
  );
  if (indexRange && valueRange) {
    return {
      count: sparse.count,
      indexComponent,
      indices: indexRange,
      values: valueRange,
    };
  }
}

/** Resolve ranges before reading bytes, including the equivalent dense size the loader would allocate. */
export function readGlbAccessor(
  accessor: GltfObject | undefined,
  rangeOf: RangeOf,
  sparseRangeOf: RangeOf
): GlbAccessor | undefined {
  if (!accessor) {
    return;
  }
  const { componentType: component, type, count, byteOffset = 0 } = accessor;
  if (
    typeof component !== "number" ||
    typeof type !== "string" ||
    !gltfIndex(count) ||
    count === 0
  ) {
    return;
  }
  const width = componentBytes.get(component);
  const components = componentCounts.get(type);
  if (!width || !components) {
    return;
  }
  const packed = width * components;
  if (count > Math.floor(MAX_STORED_MEDIA_BYTES / packed)) {
    return;
  }
  const range = accessorRange(
    rangeOf(accessor.bufferView),
    byteOffset,
    width,
    packed,
    count,
    true
  );
  if (
    accessor.bufferView === undefined ? byteOffset !== 0 : range === undefined
  ) {
    return;
  }
  const sparse =
    accessor.sparse !== undefined && components <= 4
      ? sparseAccessor(accessor.sparse, count, width, packed, sparseRangeOf)
      : undefined;
  if ((!range && !sparse) || (accessor.sparse !== undefined && !sparse)) {
    return;
  }
  if (
    sparse &&
    (range?.length ?? 0) + sparse.indices.length + sparse.values.length >
      MAX_STORED_MEDIA_BYTES
  ) {
    return;
  }
  return { count, component, type, width, packed, range, sparse };
}

function numeric(view: DataView, offset: number, component: number) {
  switch (component) {
    case 5120:
      return view.getInt8(offset);
    case 5121:
      return view.getUint8(offset);
    case 5122:
      return view.getInt16(offset, true);
    case 5123:
      return view.getUint16(offset, true);
    case 5125:
      return view.getUint32(offset, true);
    default:
      return view.getFloat32(offset, true);
  }
}

function asView(bytes: Uint8Array) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/** Sparse destinations are strictly increasing, distinct, and within the accessor. */
export async function readGlbSparseIndices(
  sparse: SparseAccessor,
  count: number,
  read: ReadRange
): Promise<((index: number) => number) | undefined> {
  const view = asView(await read(sparse.indices));
  const indexAt = (row: number) =>
    numeric(view, row * sparse.indices.stride, sparse.indexComponent);
  let previous = -1;
  for (let row = 0; row < sparse.count; row++) {
    const index = indexAt(row);
    if (index <= previous || index >= count) {
      return;
    }
    previous = index;
  }
  return indexAt;
}

/** Read the effective element from original slices. A sparse override never expands to a dense array. */
export async function readGlbAccessorValues(
  accessor: GlbAccessor,
  read: ReadRange
): Promise<((index: number, component: number) => number) | undefined> {
  const { range, sparse, component, width } = accessor;
  const indexAt = sparse
    ? await readGlbSparseIndices(sparse, accessor.count, read)
    : undefined;
  if (sparse && !indexAt) {
    return;
  }
  const base = range && asView(await read(range));
  const original = (index: number, axis: number) =>
    range && base
      ? numeric(base, index * range.stride + axis * width, component)
      : 0;
  if (!(sparse && indexAt)) {
    return original;
  }
  const values = asView(await read(sparse.values));
  let lastIndex = -1;
  let row = 0;
  return (index, axis) => {
    if (index === lastIndex + 1) {
      if (row < sparse.count && indexAt(row) < index) {
        row++;
      }
    } else if (index !== lastIndex) {
      // Triangle indexing can visit vertices out of order. Find the first row
      // at or after the requested vertex without allocating an index lookup.
      let low = 0;
      let high = sparse.count;
      while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (indexAt(middle) < index) {
          low = middle + 1;
        } else {
          high = middle;
        }
      }
      row = low;
    }
    lastIndex = index;
    return row < sparse.count && indexAt(row) === index
      ? numeric(values, row * sparse.values.stride + axis * width, component)
      : original(index, axis);
  };
}
