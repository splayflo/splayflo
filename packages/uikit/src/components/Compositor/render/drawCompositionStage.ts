import Konva from "konva";
import {
  FRAME_PRESETS,
  PALETTE_HEX,
  RENDER_QUALITY,
} from "@/components/Compositor/constants";
import type { DrawInput } from "@/components/Compositor/types";
import { adjustColoursFilter } from "@/components/Compositor/utils/adjustColoursFilter";
import { hasAdjustment } from "@/components/Compositor/utils/hasAdjustment";
import { layerCachePixelRatio } from "@/components/Compositor/utils/layerCachePixelRatio";
import { layerNodeConfig } from "@/components/Compositor/utils/layerNodeConfig";
import { listedMarks } from "@/components/Compositor/utils/listedMarks";
import { markNodeConfig } from "@/components/Compositor/utils/markNodeConfig";
import { tagNodeConfig } from "@/components/Compositor/utils/tagNodeConfig";

/** Builds the frame imperatively (no React), draws once, exports exactly W × H. */
export async function drawCompositionStage({
  scene,
  layers,
  marks,
  type,
}: DrawInput): Promise<Blob> {
  const frame = FRAME_PRESETS[scene.frame];
  const stage = new Konva.Stage({
    container: document.createElement("div"),
    width: frame.width,
    height: frame.height,
  });
  try {
    const layer = new Konva.Layer({ listening: false });
    stage.add(layer);
    if (scene.background !== "transparent") {
      layer.add(
        new Konva.Rect({
          x: 0,
          y: 0,
          width: frame.width,
          height: frame.height,
          fill: PALETTE_HEX[scene.background],
        })
      );
    }
    for (const item of layers) {
      const node = new Konva.Image({
        ...layerNodeConfig(item.layer, item.source),
        image: item.element,
      });
      layer.add(node);
      if (hasAdjustment(item.layer)) {
        node.cache({
          pixelRatio: layerCachePixelRatio(item.layer, item.source, false),
        });
        node.filters([adjustColoursFilter(item.layer)]);
      }
    }
    if (marks) {
      for (const mark of scene.marks) {
        if (mark.hidden) {
          continue;
        }
        const node = markNodeConfig(mark);
        switch (node.shape) {
          case "arrow":
            layer.add(new Konva.Arrow(node.config));
            break;
          case "line":
            layer.add(new Konva.Line(node.config));
            break;
          case "rect":
            layer.add(new Konva.Rect(node.config));
            break;
          case "ellipse":
            layer.add(new Konva.Ellipse(node.config));
            break;
          default:
            layer.add(new Konva.Text(node.config));
            break;
        }
      }
      if (scene.tagsShown) {
        for (const { mark, number } of listedMarks(scene)) {
          const tag = tagNodeConfig(mark, number, frame);
          layer.add(
            new Konva.Circle({
              x: tag.x,
              y: tag.y,
              radius: tag.radius,
              fill: tag.fill,
            })
          );
          layer.add(
            new Konva.Text({
              x: tag.x - tag.radius,
              y: tag.y - tag.radius,
              width: tag.radius * 2,
              height: tag.radius * 2,
              text: tag.text,
              fontSize: tag.fontSize,
              fontFamily: tag.fontFamily,
              fill: tag.ink,
              align: "center",
              verticalAlign: "middle",
            })
          );
        }
      }
    }
    layer.draw();
    return await stage.toBlob({
      pixelRatio: 1,
      mimeType: type,
      quality: RENDER_QUALITY,
    });
  } finally {
    stage.destroy();
  }
}
