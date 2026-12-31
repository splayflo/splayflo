import type { ReplaceRegion } from "@splayflo/uikit";
import { isRecord } from "@/utils/isRecord";
export function readFoundRegions(text: string): ReplaceRegion[] {
  let value: unknown;
  try {
    const fenced = text
      .trim()
      .match(/^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i);
    value = JSON.parse(fenced?.[1] ?? text);
  } catch {
    throw new Error(
      "Object finding returned invalid JSON. You can still select targets manually."
    );
  }
  if (!(isRecord(value) && Array.isArray(value.boxes))) {
    throw new Error("Object finding returned no valid boxes.");
  }
  return value.boxes.map((box: unknown) => {
    if (
      !isRecord(box) ||
      typeof box.label !== "string" ||
      !box.label.trim() ||
      !Array.isArray(box.box_2d) ||
      box.box_2d.length !== 4
    ) {
      throw new Error("Object finding returned an invalid target.");
    }
    const [xmin, ymin, xmax, ymax]: unknown[] = box.box_2d;
    if (
      typeof ymin !== "number" ||
      typeof xmin !== "number" ||
      typeof ymax !== "number" ||
      typeof xmax !== "number" ||
      ![ymin, xmin, ymax, xmax].every(Number.isFinite) ||
      ymin < 0 ||
      xmin < 0 ||
      ymax > 1000 ||
      xmax > 1000 ||
      ymax <= ymin ||
      xmax <= xmin
    ) {
      throw new Error(
        "Object finding returned a target outside the source image."
      );
    }
    return {
      id: crypto.randomUUID(),
      name: box.label.trim().replace(/\bgrey\b/gi, "gray"),
      x: xmin / 1000,
      y: ymin / 1000,
      width: (xmax - xmin) / 1000,
      height: (ymax - ymin) / 1000,
    };
  });
}
