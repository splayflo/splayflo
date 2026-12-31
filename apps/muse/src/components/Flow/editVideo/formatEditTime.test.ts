import { expect, test } from "bun:test";
import { formatEditTime } from "./formatEditTime";

test("the ruler and preview round consistently across minute and hour boundaries", () => {
  expect(formatEditTime(1, 24)).toBe("00:00.04");
  expect(formatEditTime(59_999, 1000)).toBe("01:00.00");
  expect(formatEditTime(3661, 1, false)).toBe("01:01:01");
  expect(formatEditTime(0, 29.97)).toBe("00:00.00");
});
