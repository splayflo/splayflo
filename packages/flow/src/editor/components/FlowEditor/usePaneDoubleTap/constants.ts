/** Touch double-tap window. d3-zoom uses 500ms for its own tap tracking; a
    shorter window keeps a slow "tap, look, tap" from adding a node. */
export const DOUBLE_TAP_MAX_DELAY_MS = 320;

/** Two taps further apart than this are two separate taps, not a double-tap. */
export const DOUBLE_TAP_MAX_DISTANCE_PX = 30;
