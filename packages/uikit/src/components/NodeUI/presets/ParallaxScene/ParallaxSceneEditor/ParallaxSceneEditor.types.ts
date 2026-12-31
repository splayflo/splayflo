import type { SceneOpening } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import type { ParallaxSceneCardProps } from "@/components/NodeUI/presets/ParallaxScene/ParallaxSceneCard/ParallaxSceneCard.types";

export type ParallaxSceneEditorProps = Pick<
  ParallaxSceneCardProps,
  | "depth"
  | "output"
  | "view"
  | "settings"
  | "move"
  | "problem"
  | "failure"
  | "render"
  | "download"
  | "playing"
  | "onPlayingChange"
  | "onEdit"
  | "onGestureEnd"
> & {
  /** The overlay's title: the node's name, or its kind. */
  title: string;
  /** Where the card was when ⤢ was pressed. */
  opening: SceneOpening;
  /** Closes full screen, with its selection for the card to take. */
  onClose: (selected: string | null) => void;
  /** Cmd+Z and its kin, for this scene's own history; true when the key was one of them. */
  onHistoryKey: (event: KeyboardEvent) => boolean;
};
