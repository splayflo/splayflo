import type {
  ParallaxFps,
  ParallaxResolution,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

export type BandId = "sub" | "low" | "mid" | "high";
export type Detector = "level" | "attack" | "release" | "pitchFall";
export type Direction = "push" | "pull";

export type BandSetting = {
  id: BandId;
  detector: Detector;
  direction: Direction;
  strength: number;
};

export type AudioRange = { start: number; end: number };

export type AudioSpeedSettings = {
  range: AudioRange;
  bands: readonly BandSetting[];
  reverseLimitMs: number;
  output?: AudioSpeedOutputSettings;
};

export type AudioSpeedOutputSettings = {
  fps: ParallaxFps;
  resolution: ParallaxResolution;
};

export type AudioSpeedMedia = { src: string; name: string };

export type SpeedTrack = {
  duration: number;
  peaks: readonly number[];
  signals: Record<BandId, Record<Detector, readonly number[]>>;
};

export type SpeedPoint = {
  forward: number;
  backward: number;
  sum: number;
  rate: number;
  position: number;
};

export type AudioSpeedRenderInput = {
  mixKey: string;
  audio: string;
  video: string;
  start: number;
  duration: number;
  curve: readonly SpeedPoint[];
};

export type AudioSpeedRenderFile = {
  blob: Blob;
  name: string;
  width: number;
  height: number;
  fps: number;
  durationMs: number;
};

export type AudioWaveformView = { zoom: number; anchor: number };
