import { MISSING_IMAGE_LABEL } from "@/components/Compositor/constants";
import type {
  CompositionImage,
  CompositionImageSource,
  CompositionLayer,
  CompositionScene,
  DrawInput,
  FontRequest,
  RenderType,
} from "@/components/Compositor/types";
import { fontRequests } from "@/components/Compositor/utils/fontRequests";
import { loadCompositionFonts } from "./loadCompositionFonts";
import { loadCompositionImage } from "./loadCompositionImage";

export type RenderCompositionArgs = {
  scene: CompositionScene;
  images: readonly CompositionImage[];
  /** false = the clean render. */
  marks: boolean;
  type?: RenderType;
};

export type RenderCompositionDeps = {
  loadImage?: (url: string) => Promise<HTMLImageElement>;
  loadFonts?: (requests: readonly FontRequest[]) => Promise<void>;
  draw?: (input: DrawInput) => Promise<Blob>;
};

/** Konva loads here, on first use, never through UIKit's barrel. */
async function drawWithKonva(input: DrawInput): Promise<Blob> {
  const { drawCompositionStage } = await import("./drawCompositionStage");
  return drawCompositionStage(input);
}

export async function renderComposition(
  { scene, images, marks, type = "image/webp" }: RenderCompositionArgs,
  deps: RenderCompositionDeps = {}
): Promise<Blob> {
  const loadImage = deps.loadImage ?? loadCompositionImage;
  const loadFonts = deps.loadFonts ?? loadCompositionFonts;
  const draw = deps.draw ?? drawWithKonva;
  const pending: {
    layer: CompositionLayer;
    label: string;
    source: CompositionImageSource;
  }[] = [];
  for (const layer of scene.layers) {
    if (layer.hidden) {
      continue;
    }
    const image = images.find((item) => item.id === layer.id);
    const label = image?.label ?? MISSING_IMAGE_LABEL;
    if (!image?.source) {
      throw new Error(`"${label}" has no image yet`);
    }
    pending.push({ layer, label, source: image.source });
  }
  const layers = await Promise.all(
    pending.map(async ({ layer, label, source }) => {
      try {
        return { layer, source, element: await loadImage(source.url) };
      } catch {
        throw new Error(`"${label}" could not be loaded`);
      }
    })
  );
  await loadFonts(fontRequests(scene, marks));
  return draw({ scene, layers, marks, type });
}
