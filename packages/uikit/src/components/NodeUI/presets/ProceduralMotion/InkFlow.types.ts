export interface InkFlowSettings {
  seed: number;
  swirl: number;
  scale: number;
  stretch: number;
  filaments: number;
  cells: number;
  relief: number;
  flow: number;
}

/** An authored ink state; the pattern seed belongs to the whole clip. */
export type InkFlowPose = Omit<InkFlowSettings, "seed" | "flow"> & {
  position: number;
};

export interface InkFlowFrame {
  settings: InkFlowSettings;
  time: number;
}

export interface InkFlowRenderer {
  canvas: HTMLCanvasElement;
  draw(frame: InkFlowFrame, size: { width: number; height: number }): void;
  dispose(): void;
}
