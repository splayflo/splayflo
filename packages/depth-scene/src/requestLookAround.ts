import type { LookAroundAnswer } from "./types";

/**
 * Asks for motion and fullscreen in one tap. Both requests start before the
 * first await: iOS honors the motion prompt only inside the gesture.
 */
export function requestLookAround(
  root: HTMLElement
): Promise<LookAroundAnswer> {
  const call = (method: unknown, self: unknown): Promise<unknown> => {
    try {
      return Promise.resolve(
        typeof method === "function" ? Reflect.apply(method, self, []) : null
      );
    } catch (error) {
      return Promise.reject(error);
    }
  };

  const orientation: unknown = Reflect.get(
    globalThis,
    "DeviceOrientationEvent"
  );
  let motion: Promise<LookAroundAnswer["motion"]>;
  if (typeof orientation !== "function") {
    motion = Promise.resolve("unavailable");
  } else {
    const ask: unknown = Reflect.get(orientation, "requestPermission");
    motion =
      typeof ask === "function"
        ? call(ask, orientation).then(
            (answer) => (answer === "granted" ? "granted" : "denied"),
            () => "denied"
          )
        : Promise.resolve("granted");
  }

  const enter: unknown =
    Reflect.get(root, "requestFullscreen") ??
    Reflect.get(root, "webkitRequestFullscreen");
  const fullscreen: Promise<LookAroundAnswer["fullscreen"]> =
    typeof enter === "function"
      ? call(enter, root).then(
          () => "entered",
          () => "refused"
        )
      : Promise.resolve("unavailable");

  return Promise.all([motion, fullscreen]).then(([motionAnswer, full]) => ({
    motion: motionAnswer,
    fullscreen: full,
  }));
}
