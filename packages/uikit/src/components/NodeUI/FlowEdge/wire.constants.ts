/**
 * Wire paint, shared by the routed edge and the drag preview. One source for
 * both is the point: they used to carry independent class strings, so releasing
 * a connection changed the wire's weight under the cursor.
 *
 * The `!` is load-bearing, not a shortcut. React Flow ships
 * `.react-flow__edge-path { stroke; stroke-width }` **unlayered**, and an
 * unlayered rule outranks every utility in `@layer utilities` whatever its
 * specificity — so the wire silently rendered at the library's 1px default and
 * ignored `--wire` entirely. The preview line is not an edge path, which is
 * exactly why it was the only wire that looked right. Every class that paints a
 * wire stroke needs the modifier for the same reason.
 */
export const WIRE_STROKE_CLASS =
  "fill-none stroke-[var(--wire,var(--color-border))]! [stroke-width:var(--wire-width,2px)]!";

/**
 * Stage-coloured underlay drawn beneath every wire. Two jobs: it lifts an
 * axis-aligned wire off an axis-aligned grid, which orthogonal routing made
 * unreadable, and it breaks the lower wire at each crossing so the over/under
 * reads. It carries no React Flow class, so plain utilities are enough.
 */
export const WIRE_HALO_CLASS =
  "pointer-events-none fill-none stroke-[var(--wire-halo,transparent)] [stroke-width:calc(var(--wire-width,2px)+var(--wire-halo-width,4px))]";
