import type { GravityParams } from "./SocketGravity.types";

export const DEFAULT_GRAVITY_PARAMS: GravityParams = {
  activationRadius: 200,
  maxTravel: 36,
  snapDistance: 24,
  breakDistance: 72,
  pullCurve: 2.4,
  stiffness: 0.18,
};
