import type {
  AudioSpeedOutputSettings,
  AudioSpeedSettings,
  BandId,
  Detector,
} from "./types";

export const AUDIO_SPEED_AUDIO = "audio-speed-audio";
export const AUDIO_SPEED_VIDEO = "audio-speed-video";
export const AUDIO_SPEED_OUT = "audio-speed-output";

export const DEFAULT_AUDIO_SPEED_OUTPUT: AudioSpeedOutputSettings = {
  fps: 30,
  resolution: "1080p",
};

export const ANALYSIS_FPS = 60;
export const BANDS = [
  { id: "sub", label: "Sub", low: 28, high: 110 },
  { id: "low", label: "Low", low: 110, high: 350 },
  { id: "mid", label: "Mid", low: 350, high: 2200 },
  { id: "high", label: "High", low: 2200, high: 9000 },
] satisfies readonly { id: BandId; label: string; low: number; high: number }[];

export const DETECTOR_OPTIONS = [
  { value: "level", label: "Level" },
  { value: "attack", label: "Attack" },
  { value: "release", label: "Release" },
] satisfies { value: Detector; label: string }[];
export const SUB_DETECTOR_OPTIONS = [
  ...DETECTOR_OPTIONS,
  { value: "pitchFall", label: "Pitch\u00A0fall" },
] satisfies { value: Detector; label: string }[];
export const DIRECTIONS = [
  { value: "push", label: "Push" },
  { value: "pull", label: "Pull" },
];

export const DEFAULT_AUDIO_SPEED_SETTINGS: AudioSpeedSettings = {
  range: { start: 0, end: 4 },
  reverseLimitMs: 17,
  bands: [
    { id: "sub", detector: "pitchFall", direction: "pull", strength: 10 },
    { id: "low", detector: "attack", direction: "push", strength: 6 },
    { id: "mid", detector: "level", direction: "push", strength: 3 },
    { id: "high", detector: "attack", direction: "pull", strength: 2 },
  ],
};
