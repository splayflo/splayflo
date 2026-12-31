export type NodeSocketModality =
  | { shape: "circle"; subtype: "text" | "number" | "boolean" | "date" }
  | { shape: "square"; subtype: "json" | "table" | "record" }
  | {
      shape: "diamond";
      subtype: "raster" | "vector" | "audio" | "video" | "mesh";
    }
  | { shape: "hexagon"; subtype: "polymorphic" };

export type NodeSocketShape = NodeSocketModality["shape"];
export type NodeSocketSubtype = NodeSocketModality["subtype"];
export type NodeSocketSide = "left" | "right";
export type NodeSocketState =
  | "idle"
  | "active"
  | "pending"
  | "error"
  | "wired"
  | "available";

/** Rendered width (px) of the visible socket artwork. Height tracks the shape ratio. */
export const NODE_SOCKET_ART_PX = 18;

type ColorClassPair = { fill: string; stroke: string; text: string };

const tokenName = (
  shape: NodeSocketShape,
  subtype: NodeSocketSubtype
): string => `socket-${shape}-${subtype}`;

export function socketColorClasses(
  shape: NodeSocketShape,
  subtype: NodeSocketSubtype
): ColorClassPair {
  const token = tokenName(shape, subtype);
  return {
    fill: `fill-${token}`,
    stroke: `stroke-${token}`,
    // `text-*` sets `color`, which the glow keyframes read via `currentColor`
    // so the drop-shadow matches the socket hue instead of inheriting grey.
    text: `text-${token}`,
  };
}

/**
 * The class that tints a wire with this socket's hue, muted
 * (`@utility wire-socket-*` in canvas-themes.css). It sets `--wire`, so it goes
 * on an element that encloses the wire's stroke.
 */
export function wireColorClass(socket: NodeSocketModality): string {
  return `wire-${tokenName(socket.shape, socket.subtype)}`;
}
