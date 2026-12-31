import { expect, test } from "bun:test";
import { fitEditLayer } from "./fitEditLayer";

test("fit and position a complete portrait inside a wide output without changing its aspect ratio", () => {
  const size = { width: 1600, height: 900 };
  const fit = fitEditLayer({ x: 0.5, y: 1, scale: 1 }, size, 480, 720);
  expect(fit).toEqual({
    x: 500,
    y: 0,
    width: 600,
    height: 900,
    roomX: 1000,
    roomY: 0,
  });
  expect(fitEditLayer({ x: 1, y: 0.5, scale: 0.5 }, size, 480, 720)).toEqual({
    x: 1300,
    y: 225,
    width: 300,
    height: 450,
    roomX: 1300,
    roomY: 450,
  });
  const full = fitEditLayer({ x: 1, y: 1, scale: 1 }, size, 320, 180);
  expect(full).toMatchObject({ roomX: 0, roomY: 0, x: 0, y: 0 });
});
