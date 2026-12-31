/** The canvas document's two top-level maps, keyed by element id (spec §1). */
export const NODES_MAP = "nodes";
export const EDGES_MAP = "edges";
/** An element's place in its list: a fractional index, ties broken by id. */
export const RANK_KEY = "rank";
/** An element's data: a `Y.Map` with one entry per data key. */
export const DATA_KEY = "data";

/** Top-level fields each device keeps to itself (spec Decisions, row 5). */
export const NODE_PER_DEVICE_FIELDS: ReadonlySet<string> = new Set([
  "selected",
  "measured",
  "dragging",
  "resizing",
]);
export const EDGE_PER_DEVICE_FIELDS: ReadonlySet<string> = new Set([
  "selected",
]);
export const EDGE_PER_DEVICE_DATA_KEYS: ReadonlySet<string> = new Set([
  "state",
  "sliceMarked",
]);

/** Written only when the canvas is quiet (spec Decisions, row 11). */
export const GEOMETRY_FIELDS = [
  "position",
  "width",
  "height",
] satisfies readonly ("position" | "width" | "height")[];
/** A refit adds and subtracts the same shift; less than this is rounding. */
export const GEOMETRY_EPSILON = 1e-6;

/** Origins of the bridge's own transactions. Never null: Yjs tracks null. */
export const SEED_ORIGIN = { canvasDoc: "seed" } satisfies Record<
  string,
  string
>;
export const LOCAL_ORIGIN = { canvasDoc: "local" } satisfies Record<
  string,
  string
>;
