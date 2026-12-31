import { expect, test } from "bun:test";
import type { MeResponse } from "@splayflo/wire";
import { accountLabel } from "./accountLabel";

test("the local account shows its username without changing hosted addresses", () => {
  const stored = { id: "owner", email: "studio_1@muse.invalid" };
  const person = {
    ...stored,
    name: "Studio_1",
    role: "user",
    development: false,
  } satisfies MeResponse;
  expect(accountLabel(person, true)).toBe("Studio_1");
  expect(accountLabel(stored, true)).toBe("studio_1");
  expect(accountLabel(person, false)).toBe(person.email);
  expect(accountLabel(stored, false)).toBe(person.email);
});
