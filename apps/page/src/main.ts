import "./style.css";
import { canLookAround, createDepthScene } from "@splayflo/depth-scene";
import { fadeIn } from "./fadeIn";
import { fetchPage } from "./fetchPage";
import { loadPagePictures } from "./loadPagePictures";
import { readPageId } from "./readPageId";
import { shouldOfferLookAround } from "./shouldOfferLookAround";
import { wireLookAround } from "./wireLookAround";

const MISSING = "This page isn't available";
const FAILED = "This page could not be loaded. Try again later.";
const PICTURE_FAILED = "The picture could not be loaded.";

function byId(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`index.html has no #${id}`);
  }
  return element;
}

const room = byId("room");
const look = byId("look");
const recenter = byId("recenter");
const note = byId("note");
const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");

function say(text: string): void {
  note.textContent = text;
  fadeIn(note, motionPreference.matches);
}

async function start(): Promise<void> {
  const id = readPageId(window.location.pathname);
  if (id === null) {
    say(MISSING);
    return;
  }
  const answer = await fetchPage(id);
  if (answer.kind === "missing") {
    say(MISSING);
    return;
  }
  if (answer.kind === "failed") {
    say(FAILED);
    return;
  }
  const { page } = answer;
  document.title = page.name;

  let picture: HTMLImageElement;
  let depth: HTMLImageElement;
  try {
    ({ picture, depth } = await loadPagePictures(page));
  } catch {
    say(PICTURE_FAILED);
    return;
  }

  let disposeScene: (() => void) | null = null;
  const mountScene = () => {
    disposeScene?.();
    const lifecycle = new AbortController();
    const reducedMotion = motionPreference.matches;
    const scene = createDepthScene(room, {
      picture,
      depth,
      convention: page.convention,
      fit: "cover",
      drag: true,
      reducedMotion,
    });
    disposeScene = () => {
      lifecycle.abort();
      scene.dispose();
      for (const control of [look, recenter]) {
        for (const animation of control.getAnimations()) {
          animation.cancel();
        }
        control.hidden = true;
      }
    };

    // Only a touch screen that sends orientation gets the tap. Reduced
    // motion keeps the room centered and still, including a live change.
    if (shouldOfferLookAround(canLookAround(window), reducedMotion)) {
      wireLookAround(look, recenter, scene, reducedMotion, lifecycle.signal);
    }
  };
  mountScene();
  motionPreference.addEventListener("change", mountScene);
}

// Anything unexpected (the scene refusing to start, say) still ends on a line,
// never a black page.
start().catch(() => {
  say(FAILED);
});
