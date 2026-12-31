const active = new WeakMap<Document, HTMLAudioElement>();
/** One audible player per document. Released elements cannot retain a page. */
export function claimAudioPlayback(audio: HTMLAudioElement): () => void {
  const document = audio.ownerDocument;
  for (const other of document.querySelectorAll("audio")) {
    if (other !== audio && !other.paused) {
      other.pause();
    }
  }
  const previous = active.get(document);
  if (previous && previous !== audio) {
    previous.pause();
  }
  active.set(document, audio);
  return () => {
    if (active.get(document) === audio) {
      active.delete(document);
    }
  };
}
