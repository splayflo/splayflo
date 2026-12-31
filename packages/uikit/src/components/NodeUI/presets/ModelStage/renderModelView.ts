import { Box3, WebGLRenderer } from "three";
import { buildModelScene } from "./buildModelScene";
import { MODEL_RENDER_MARGIN_PX, MODEL_VIEW_LONG_SIDE_PX } from "./constants";
import { createModelPainter, type ModelPainter } from "./createModelPainter";
import { cropModelPicture } from "./cropModelPicture";
import { loadModelFile } from "./loadModelFile";
import type { ModelLook, ModelView, ModelViewRender } from "./types";
import { viewCamera } from "./viewCamera";

type RenderModelViewArgs = {
  bytes: ArrayBuffer;
  mediaType: string;
  view: ModelView;
  look: ModelLook;
};

/** Renders run one at a time across the page, each with a context of its own. */
let queue: Promise<unknown> = Promise.resolve();

function toPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error("The picture could not be encoded")),
      "image/png"
    );
  });
}

async function draw({
  bytes,
  mediaType,
  view,
  look,
}: RenderModelViewArgs): Promise<ModelViewRender> {
  const model = buildModelScene(await loadModelFile(bytes, mediaType), look);
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  let painter: ModelPainter | undefined;
  try {
    painter = createModelPainter(renderer);
    const size = MODEL_VIEW_LONG_SIDE_PX;
    renderer.setPixelRatio(1);
    renderer.setSize(size, size, false);
    renderer.setClearColor(0x00_00_00, 0);
    const camera = viewCamera(view, new Box3().setFromObject(model.model), 1);
    painter.paint(model, camera);

    // Cropped to the model's tight outline and a small margin, its long side
    // scaled to the View's size; the rest is transparent.
    const cropped = cropModelPicture(
      renderer.domElement,
      { width: size, height: size },
      MODEL_RENDER_MARGIN_PX,
      size
    );
    if (cropped === null) {
      throw new Error("The model drew nothing");
    }
    return {
      png: await toPng(cropped.picture),
      notes: model.notes,
      crop: {
        left: cropped.crop.left / size,
        top: cropped.crop.top / size,
        width: cropped.crop.width / size,
        height: cropped.crop.height / size,
      },
    };
  } finally {
    model.dispose();
    painter?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

/**
 * The View: a PNG of the whole model alone on a transparent background, at the
 * card's angle and lens, in its light and shading, framed tight on its outline, the long side 2048 px.
 * It resolves with the notes about the file (`ModelNote`), which the card
 * shows under the picture. One short-lived WebGL context per picture, disposed once it is out; pictures
 * are drawn one at a time.
 */
export function renderModelView(
  args: RenderModelViewArgs
): Promise<ModelViewRender> {
  const run = queue.then(() => draw(args));
  queue = run.catch(() => undefined);
  return run;
}
