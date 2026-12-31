const TARGET_LONG_SIDE = 512;
const MIN_SIDE = 64;
const RATIO = /^(\d+)\s*:\s*(\d+)$/;

export function mockImageSize(aspectRatio: string | undefined): {
  width: number;
  height: number;
} {
  const match = RATIO.exec((aspectRatio ?? "").trim());
  const w = Number(match?.[1] ?? 0);
  const h = Number(match?.[2] ?? 0);
  if (w <= 0 || h <= 0) {
    return { width: TARGET_LONG_SIDE, height: TARGET_LONG_SIDE };
  }

  const scale = TARGET_LONG_SIDE / Math.max(w, h);
  return {
    width: Math.max(MIN_SIDE, Math.round(w * scale)),
    height: Math.max(MIN_SIDE, Math.round(h * scale)),
  };
}
