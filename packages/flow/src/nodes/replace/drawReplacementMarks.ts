import type { ReplacePlan } from "./types";

/** Paint on the whole source at native size; the editor and model use the same normalized geometry. */
export function drawReplacementMarks(
  context: Pick<
    CanvasRenderingContext2D,
    | "lineWidth"
    | "font"
    | "textBaseline"
    | "strokeStyle"
    | "beginPath"
    | "moveTo"
    | "lineTo"
    | "closePath"
    | "stroke"
    | "strokeRect"
    | "fillStyle"
    | "fillRect"
    | "fillText"
  > & { measureText: (text: string) => { width: number } },
  plan: ReplacePlan
): void {
  const { width, height } = plan.source;
  const line = Math.max(2, width / 512);
  const font = Math.max(14, width / 64);
  context.lineWidth = line;
  context.font = `bold ${font}px sans-serif`;
  context.textBaseline = "top";
  const labels = new Map<
    string,
    { region: ReplacePlan["regions"][number][number]; numbers: number[] }
  >();
  plan.regions.forEach((group, index) => {
    for (const region of group) {
      const previous = labels.get(region.id);
      if (previous) {
        previous.numbers.push(index + 1);
      } else {
        labels.set(region.id, { region, numbers: [index + 1] });
      }
    }
  });
  for (const { region, numbers } of labels.values()) {
    const x = region.x * width,
      y = region.y * height,
      w = region.width * width,
      h = region.height * height;
    context.strokeStyle = "#e0322b";
    if (region.points?.length) {
      context.beginPath();
      for (const [index, point] of region.points.entries()) {
        const px = x + point.x * w;
        const py = y + point.y * h;
        if (index === 0) {
          context.moveTo(px, py);
        } else {
          context.lineTo(px, py);
        }
      }
      context.closePath();
      context.stroke();
    } else {
      context.strokeRect(
        x + line / 2,
        y + line / 2,
        Math.max(0, w - line),
        Math.max(0, h - line)
      );
    }
    const label = numbers.join(", ");
    const labelWidth = context.measureText(label).width + line * 4;
    const lx = Math.min(x, width - labelWidth),
      ly = Math.min(y, height - font - line * 4);
    context.fillStyle = "#e0322b";
    context.fillRect(lx, ly, labelWidth, font + line * 4);
    context.fillStyle = "#ffffff";
    context.fillText(label, lx + line * 2, ly + line * 2);
  }
}
