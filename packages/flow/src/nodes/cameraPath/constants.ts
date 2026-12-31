import type { CameraPath } from "@splayflo/models";

/**
 * A new path: the camera holds the front view at distance 1, where the start
 * image was taken from, for the whole clip. Five seconds is the default
 * duration of fal's camera-controls endpoint.
 */
export const DEFAULT_CAMERA_PATH = {
  keyframes: [
    { time: 0, azimuth: 0, elevation: 0, distance: 1 },
    { time: 1, azimuth: 0, elevation: 0, distance: 1 },
  ],
  duration: 5,
} satisfies CameraPath;
