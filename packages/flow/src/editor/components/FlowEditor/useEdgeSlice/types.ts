// Bezier primitives live in UIKit: FlowEdge needs them too, and UIKit is the
// package flow depends on, not the other way round.
import type { Point } from "@splayflo/uikit";

export type { CubicCurve, Point } from "@splayflo/uikit";

/** Sampled edge polylines in flow coordinates, keyed by edge id. */
export type EdgeGeometry = Map<string, Point[]>;

export type SliceViewport = { x: number; y: number; zoom: number };
