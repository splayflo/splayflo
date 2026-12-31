export type Vec2 = { x: number; y: number };

export type SocketSide = "input" | "output";

/** A socket registered for gravity: its node, side, and home (untransformed) position. */
export type RegisteredSocket = {
  id: string;
  nodeId: string;
  side: SocketSide;
  /** Home position in canvas pixels (node at rest). */
  home: Vec2;
};

/** Drag in progress: the source output socket the wire is being pulled from. */
export type DragState = { sourceSocketId: string } | null;

/** Tunable gravity parameters (also the Storybook control surface). */
export type GravityParams = {
  /** Cursor must be within this many px of a socket home for any pull. */
  activationRadius: number;
  /** Max px a node may drift from its home. */
  maxTravel: number;
  /**
   * The drifted socket catches the cursor once it is within this px of it. A
   * caught socket moves with the cursor and is the one a release joins.
   */
  snapDistance: number;
  /**
   * A caught socket tears off once the cursor is this many px from its home.
   * Keep it well above the distance the catch happens at, or the socket
   * catches and lets go on alternate frames.
   */
  breakDistance: number;
  /** Power applied to normalized proximity (higher = sharper near the socket). */
  pullCurve: number;
  /** Velocity-spring stiffness for node drift (prototype default 0.18). */
  stiffness: number;
};

/** The snap-ready target handle during a connection drag, or null. */
export type SnapCandidate = { nodeId: string; handleId: string } | null;

/**
 * The handle a connection drag started from: its node, id, and whether it is the
 * connection's source (output) or target (input) side.
 */
export type GravityDragFrom = {
  nodeId: string;
  handleId: string;
  isSource: boolean;
};

/** A candidate target handle a drifting node could offer to the drag. */
export type GravityTargetHandle = { nodeId: string; handleId: string };

/**
 * Predicate deciding whether a candidate handle is a valid drop target for the
 * in-progress drag. Injected by the consumer so the domain-neutral hook only
 * drifts nodes the app would actually let connect. When omitted, every handle on
 * the compatible side is eligible (no validity filtering).
 */
export type IsValidGravityTarget = (
  from: GravityDragFrom,
  target: GravityTargetHandle
) => boolean;
