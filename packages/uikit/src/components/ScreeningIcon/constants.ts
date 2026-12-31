export type ScreeningGlyph = {
  path: string;
  style?: "filled";
};

export const SCREENING_GLYPHS = {
  transportPlay: {
    path: "M5 4Q5 1.8 7 3L21 11q1.6 1 0 2L7 21q-2 1.2-2-1Z",
    style: "filled",
  },
  pause: {
    path: "M5 3.5h5v17H5zM14 3.5h5v17h-5z",
    style: "filled",
  },
  replay: { path: "M20.5 10a8.6 8.6 0 1 0-2 8M20.5 4v6h-6" },
  reset: { path: "M3.5 10a8.6 8.6 0 1 1 2 8M3.5 4v6h6" },
  pointer: {
    path: "M3 2 22 12 13 14 10 22Z",
    style: "filled",
  },
  fullscreen: {
    path: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M3 3l5 5m8 8 5 5M3 21l5-5m8-8 5-5",
  },
  camera: {
    path: "M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0m7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0",
  },
  fit: { path: "M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5" },
  zoomIn: {
    path: "M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0M16 16l5 5M7.5 10.5h6M10.5 7.5v6",
  },
  zoomOut: {
    path: "M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0M16 16l5 5M7.5 10.5h6",
  },
  play: {
    path: "M7 5.5a1.25 1.25 0 0 1 1.92-1.05l11 6.5a1.23 1.23 0 0 1 0 2.1l-11 6.5A1.25 1.25 0 0 1 7 18.5Z",
    style: "filled",
  },
  options: {
    path: "M7 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm7 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm7 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
    style: "filled",
  },
  right: { path: "M4.5 12h15m-6-6 6 6-6 6" },
  left: { path: "M19.5 12h-15m6-6-6 6 6 6" },
  down: { path: "M12 4.5v15m-6-6 6 6 6-6" },
} satisfies Record<string, ScreeningGlyph>;
