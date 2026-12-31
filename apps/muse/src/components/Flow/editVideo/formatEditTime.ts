/** A single centisecond clock for the player, ruler and bin. */
export function formatEditTime(frames: number, fps: number, precise = true) {
  const hundredths = Math.round((Math.max(0, frames) * 100) / fps);
  const pad = (n: number) => String(n).padStart(2, "0");
  const hours = Math.floor(hundredths / 360_000);
  const minutes = pad(Math.floor(hundredths / 6000) % 60);
  const seconds = pad(Math.floor(hundredths / 100) % 60);
  const fraction = precise ? `.${pad(hundredths % 100)}` : "";
  return `${hours ? `${pad(hours)}:` : ""}${minutes}:${seconds}${fraction}`;
}
