/**
 * Authoritative node-level state. State shows via the animated status icon
 * (Node.Status) plus the per-state border tint. Motion is confined to that
 * icon — hover/state-enter for most states, a continuous spin for `running`. The
 * node body's drop shadow springs up while `lifted` (drag), but its colors and
 * layout never animate.
 *
 * State progression depends on whether the node fetches/derives (async) or is a
 * pure picker (sync):
 * - Sync picker (for example, a model selected without a fetch): `idle` until a value is
 *   chosen, then straight to `complete`. It never passes through `ready`.
 * - Async (fetch/derive — e.g. analyzer/llm/viewer): `idle` → `ready` once all
 *   required inputs are satisfied → `running` during the fetch → `complete` once
 *   an output exists → `dirty` if inputs change after completing.
 *
 * So `ready` means "inputs satisfied, output not produced yet" and only applies
 * to async nodes; a picked-but-not-fetched sync node is already `complete`.
 */
export type NodeState =
  | "idle"
  | "ready"
  | "running"
  | "complete"
  | "error"
  | "dirty";

/** How a logical input is filled: inline (editable control), wired (upstream socket feeds it), or fanin (multi-wire count, no control). */
export type NodeRowBinding = "inline" | "wired" | "fanin";
