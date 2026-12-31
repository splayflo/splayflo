import { claimAudioPlayback } from "./claimAudioPlayback";

const observers = new WeakMap<
  Document,
  { users: number; play: (event: Event) => void }
>();
/** Capture native preview playback too; HTML media play events do not bubble. */
export function observeAudioPlayback(document: Document): () => void {
  let observer = observers.get(document);
  if (!observer) {
    observer = {
      users: 0,
      play: (event) => {
        if (event.target instanceof HTMLAudioElement) {
          claimAudioPlayback(event.target);
        }
      },
    };
    observers.set(document, observer);
    document.addEventListener("play", observer.play, true);
  }
  observer.users++;
  const current = observer;
  return () => {
    current.users--;
    if (current.users === 0) {
      document.removeEventListener("play", current.play, true);
      observers.delete(document);
    }
  };
}
