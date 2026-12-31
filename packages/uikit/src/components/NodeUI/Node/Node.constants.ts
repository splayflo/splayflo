/** A single drop-shadow layer's animatable dimensions (color comes from a token). */
export type NodeShadowEndpoint = {
  /** Vertical offset in px. */
  offsetY: number;
  /** Blur radius in px. */
  blur: number;
  /** Shadow alpha 0–1. */
  opacity: number;
};

/**
 * A theme-balanced pair of shadow endpoints. A black shadow reads stronger over a
 * light background than over a dark one at the same alpha, so each theme carries its
 * own opacity: lighter in light mode, deeper in dark mode.
 */
export type NodeShadowTheme = {
  idle: NodeShadowEndpoint;
  lifted: NodeShadowEndpoint;
};

/** Light theme — alphas mirror --node-shadow-idle (idle) in theme.css. */
export const NODE_SHADOW_LIGHT: NodeShadowTheme = {
  idle: { offsetY: 8, blur: 20, opacity: 0.1 },
  lifted: { offsetY: 24, blur: 50, opacity: 0.3 },
};

/** Dark theme — deeper alphas so the shadow still reads over a dark canvas. */
export const NODE_SHADOW_DARK: NodeShadowTheme = {
  idle: { offsetY: 8, blur: 20, opacity: 0.35 },
  lifted: { offsetY: 24, blur: 50, opacity: 0.6 },
};
