import { atom } from "nanostores";

/** The one preview card that plays, by node id: a Parallax Scene or a Camera Move (each spec's "Playing"). */
export const $playingScene = atom<string | null>(null);

/** ▶ on a card: it plays, and the one playing before pauses. */
export function playScene(nodeId: string): void {
  $playingScene.set(nodeId);
}

/** ❚❚, an edit, or the card leaving: only the playing card's pause counts. */
export function pauseScene(nodeId: string): void {
  if ($playingScene.get() === nodeId) {
    $playingScene.set(null);
  }
}

/** A card on screen that could play: it plays only if none does. */
export function claimAutoPlay(nodeId: string): void {
  if ($playingScene.get() === null) {
    $playingScene.set(nodeId);
  }
}

export function resetFlowPlayingScene(): void {
  $playingScene.set(null);
}
