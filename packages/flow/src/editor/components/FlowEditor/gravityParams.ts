import {
  DEFAULT_GRAVITY_PARAMS,
  type GravityParams,
  NODE_SOCKET_ART_PX,
} from "@splayflo/uikit";

/**
 * Socket-gravity tuning for the Flow editor. Seeded from the Storybook demo's
 * tuned values while falling back to the shared library defaults.
 */
export const GRAVITY_PARAMS: GravityParams = {
  ...DEFAULT_GRAVITY_PARAMS,
  activationRadius: 150,
  // The socket art's radius: gravity has already pulled the socket to the
  // cursor, so it catches once the cursor is on it, not beside it.
  snapDistance: NODE_SOCKET_ART_PX / 2,
  // Twice `maxTravel`: past the hold's reach the socket stretches behind the
  // cursor for as far again before it tears off.
  breakDistance: 72,
  pullCurve: 4,
  stiffness: 0.15,
};
