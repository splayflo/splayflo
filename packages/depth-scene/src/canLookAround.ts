/** True on a touch screen that sends orientation events: the page offers "Tap to look around" there. */
export function canLookAround(win: {
  matchMedia(query: string): { matches: boolean };
}): boolean {
  return (
    win.matchMedia("(pointer: coarse)").matches &&
    typeof Reflect.get(globalThis, "DeviceOrientationEvent") === "function"
  );
}
