import type {
  AudioMediaRef,
  EditSoundCue,
  SpeedPoint,
  VideoPlacement,
} from "@splayflo/flow";
import type { EditTrack } from "./indexEditTracks";
import type { EditAudio } from "./readEditAudio";

export type EditVideoSources = {
  tracks: (EditTrack & { audio: EditAudio | null; audioError?: string })[];
  fps: number;
  width: number;
  height: number;
};

export type ResolvedEditSoundCue = EditSoundCue & {
  startFrame: number;
  lengthFrames: number;
};

export type PreparedEditSequenceAudio = {
  soundtrack: AudioBuffer | null;
  effects: readonly { cue: EditSoundCue; buffer: AudioBuffer }[];
};

export type EditTiming = {
  tracks: readonly { boundaries: readonly number[] }[];
  fps: number;
};

export type EditPicture = {
  clip: number;
  frame: number;
  speed: number;
};

export type EditSourceSlot = EditPicture & {
  endTick: number;
};

export type EditSourceAnchor = {
  ordinal: number;
  clip: number;
  point: SpeedPoint;
};

export type EditSourceLayout = {
  slots: readonly EditSourceSlot[];
  anchors: readonly EditSourceAnchor[];
  spans: readonly { start: number; end: number }[];
};

export type TrackKind = "video" | "audio";

export type TimelineClip =
  | (VideoPlacement & { available: number })
  | {
      id: string;
      media: AudioMediaRef;
      start: number;
      length: number;
      offset: number;
      available: number;
      speed: 1;
      muted: boolean;
      volume: number;
      fadeIn: number;
      fadeOut: number;
      fadeInRamp?: EditSoundCue["fadeInRamp"];
      fadeOutRamp?: EditSoundCue["fadeOutRamp"];
    };
export type TimelineLane = {
  id: string;
  hidden: boolean;
  muted: boolean;
  clips: readonly TimelineClip[];
};
export type TimelineModel = Record<TrackKind, readonly TimelineLane[]>;
export type ClipSelection = { kind: TrackKind; id: string };
export type SelectedClip = ClipSelection & {
  index: number;
  clip: TimelineClip;
};
export type ClipEdge = "start" | "end";
export type ClipProperty =
  | "volume"
  | "opacity"
  | "scale"
  | "x"
  | "y"
  | "fadeIn"
  | "fadeOut";
export type TimelineEdit =
  | { type: "addTrack"; newId: string }
  | { type: "removeTrack" | "hideTrack" | "muteTrack"; index: number }
  | { type: "insert"; clip: TimelineClip; index: number }
  | { type: "move"; id: string; start: number; index: number }
  | { type: "position"; id: string; x: number; y: number }
  | { type: "trim"; id: string; edge: ClipEdge; frame: number }
  | { type: "split"; id: string; frame: number; newId: string; fps: number }
  | { type: "speed"; id: string; speed: number }
  | { type: "set"; id: string; property: ClipProperty; value: number }
  | { type: "mute" | "delete"; id: string };

export type TimelineCommand = (
  kind: TrackKind,
  edit: TimelineEdit,
  preview?: boolean
) => void;
export type TimelineArt = {
  frames: readonly HTMLCanvasElement[];
  peaks: readonly number[];
};
