import { afterEach, expect, test } from "bun:test";
import { canLookAround } from "./canLookAround";

const saved = Reflect.get(globalThis, "DeviceOrientationEvent");

afterEach(() => {
  Reflect.set(globalThis, "DeviceOrientationEvent", saved);
});

function windowWith(coarse: boolean) {
  return {
    matchMedia: (query: string) => ({
      matches: coarse && query === "(pointer: coarse)",
    }),
  };
}

test("a coarse pointer with orientation events can look around", () => {
  expect(canLookAround(windowWith(true))).toBe(true);
});

test("a mouse cannot", () => {
  expect(canLookAround(windowWith(false))).toBe(false);
});

test("a touch screen without orientation events cannot", () => {
  Reflect.deleteProperty(globalThis, "DeviceOrientationEvent");
  expect(canLookAround(windowWith(true))).toBe(false);
});

test("takes a real window", () => {
  expect(canLookAround(window)).toBe(
    window.matchMedia("(pointer: coarse)").matches
  );
});
